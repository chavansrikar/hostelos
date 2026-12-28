import HostelDetailClient from "./hostel-detail";

export default async function OwnerHostelDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <HostelDetailClient hostelId={id} />;
}
