import { EditorClient } from "@/components/EditorClient";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditorPage({ params }: PageProps) {
  const { id } = await params;
  return <EditorClient proposalId={id} />;
}
