import type { GeofenceReason, Hostel, LocationEvidenceInput, ManualVerificationPolicy } from "./types";

/**
 * Geofence + return-location eligibility for the student return workflow.
 *
 * Design notes:
 *  - GPS is supporting evidence, never absolute proof. A student's return
 *    confirmation is validated against the hostel's configured geofence and
 *    still requires a warden to verify the physical return.
 *  - Configuration lives on each hostel (validated in admin.updateHostel),
 *    never hardcoded here.
 *  - Browser geolocation is only requested from an explicit user action on
 *    the return screen; no background tracking is performed or stored.
 */

export interface GeofenceConfig {
  latitude: number;
  longitude: number;
  radiusM: number;
  accuracyThresholdM: number;
  freshnessThresholdS: number;
  manualVerificationPolicy: ManualVerificationPolicy;
}

export const DEFAULT_ACCURACY_THRESHOLD_M = 150;
export const DEFAULT_FRESHNESS_THRESHOLD_S = 300;
export const DEFAULT_GEOFENCE_RADIUS_M = 250;

/** Returns null when the hostel has no complete geofence configured (legacy mode). */
export function geofenceConfigOf(hostel: Pick<Hostel, "latitude" | "longitude" | "geofenceRadiusM" | "accuracyThresholdM" | "freshnessThresholdS" | "manualVerificationPolicy"> | null | undefined): GeofenceConfig | null {
  if (!hostel) return null;
  if (typeof hostel.latitude !== "number" || typeof hostel.longitude !== "number") return null;
  if (!Number.isFinite(hostel.latitude) || !Number.isFinite(hostel.longitude)) return null;
  if (hostel.latitude < -90 || hostel.latitude > 90 || hostel.longitude < -180 || hostel.longitude > 180) return null;
  return {
    latitude: hostel.latitude,
    longitude: hostel.longitude,
    radiusM: hostel.geofenceRadiusM ?? DEFAULT_GEOFENCE_RADIUS_M,
    accuracyThresholdM: hostel.accuracyThresholdM ?? DEFAULT_ACCURACY_THRESHOLD_M,
    freshnessThresholdS: hostel.freshnessThresholdS ?? DEFAULT_FRESHNESS_THRESHOLD_S,
    manualVerificationPolicy: hostel.manualVerificationPolicy ?? "allow_with_reason",
  };
}

/** Haversine great-circle distance in metres. */
export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // mean Earth radius (m)
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export interface GeofenceEvaluation {
  eligible: boolean;
  reason: GeofenceReason;
  distanceM: number | null;
  radiusM: number | null;
  accuracyM: number | null;
  maxAccuracyM: number | null;
  ageSeconds: number | null;
  freshnessThresholdS: number | null;
  /** Short English diagnostic; UI maps `reason` to translated copy. */
  message: string;
}

export function isValidCoordinate(latitude: unknown, longitude: unknown): boolean {
  return (
    typeof latitude === "number" &&
    typeof longitude === "number" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

/**
 * Independently evaluates a location fix against a hostel's geofence.
 * Order of checks: configured → coordinate validity → freshness → accuracy → distance.
 */
export function evaluateReturnLocation(
  hostel: Pick<Hostel, "latitude" | "longitude" | "geofenceRadiusM" | "accuracyThresholdM" | "freshnessThresholdS" | "manualVerificationPolicy"> | null | undefined,
  location: LocationEvidenceInput | null | undefined,
  now: Date,
): GeofenceEvaluation {
  const config = geofenceConfigOf(hostel);
  if (!config) {
    return {
      eligible: true,
      reason: "not_configured",
      distanceM: null,
      radiusM: null,
      accuracyM: location?.accuracyM ?? null,
      maxAccuracyM: null,
      ageSeconds: null,
      freshnessThresholdS: null,
      message: "No geofence configured for this hostel; return confirmation is allowed without GPS.",
    };
  }
  const base = {
    eligible: false,
    distanceM: null,
    radiusM: config.radiusM,
    accuracyM: location?.accuracyM ?? null,
    maxAccuracyM: config.accuracyThresholdM,
    ageSeconds: null,
    freshnessThresholdS: config.freshnessThresholdS,
  };
  if (!location) {
    return { ...base, reason: "location_missing", message: "Location is required to confirm your return." };
  }
  const capturedMs = new Date(location.capturedAt).getTime();
  const accuracyM = location.accuracyM;
  if (
    !isValidCoordinate(location.latitude, location.longitude) ||
    !Number.isFinite(accuracyM) ||
    accuracyM < 0 ||
    accuracyM > 100000 ||
    Number.isNaN(capturedMs)
  ) {
    return { ...base, reason: "invalid_location", message: "The location reading is not valid." };
  }
  const ageSeconds = Math.round((now.getTime() - capturedMs) / 1000);
  if (ageSeconds > config.freshnessThresholdS) {
    return {
      ...base,
      reason: "stale_location",
      ageSeconds,
      message: "The location reading is too old. Refresh your location and try again.",
    };
  }
  if (ageSeconds < -120) {
    return {
      ...base,
      reason: "invalid_location",
      ageSeconds,
      message: "The location timestamp is in the future.",
    };
  }
  const distance = haversineMeters(config.latitude, config.longitude, location.latitude, location.longitude);
  const distanceM = Math.round(distance);
  if (accuracyM > config.accuracyThresholdM) {
    return {
      ...base,
      reason: "low_accuracy",
      distanceM,
      ageSeconds,
      message: `Location accuracy is too low (±${Math.round(accuracyM)} m). Move to an open area and try again.`,
    };
  }
  if (distance > config.radiusM) {
    return {
      ...base,
      reason: "outside_geofence",
      distanceM,
      ageSeconds,
      message: `You are about ${distanceM} m from the hostel gate; the allowed radius is ${config.radiusM} m.`,
    };
  }
  return {
    eligible: true,
    reason: "eligible",
    distanceM,
    ageSeconds,
    radiusM: config.radiusM,
    accuracyM,
    maxAccuracyM: config.accuracyThresholdM,
    freshnessThresholdS: config.freshnessThresholdS,
    message: "You are near your hostel.",
  };
}

/** Error code mapping for failed geofence eligibility (shared by reducer and API). */
export function geofenceErrorCode(reason: GeofenceReason): string | null {
  switch (reason) {
    case "eligible":
    case "not_configured":
      return null;
    case "location_missing":
      return "GEOFENCE_REQUIRED";
    case "outside_geofence":
      return "OUTSIDE_GEOFENCE";
    case "low_accuracy":
      return "LOW_ACCURACY";
    case "stale_location":
      return "STALE_LOCATION";
    case "invalid_location":
      return "INVALID_LOCATION";
  }
}
