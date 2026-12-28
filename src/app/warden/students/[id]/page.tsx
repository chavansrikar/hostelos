import StudentDetailClient from "./student-detail";

export default async function WardenStudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <StudentDetailClient studentId={id} />;
}
