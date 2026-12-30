import { Suspense } from "react";
import { KhataDetailView } from "@/components/khata-detail-view";
import { requirePageUser } from "@/lib/session-cookie";

async function WorkerKhataContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ month?: string; day?: string }>;
}) {
  const user = await requirePageUser(["WORKER"]);
  const { id } = await params;
  const sp = await searchParams;
  return (
    <KhataDetailView
      user={user}
      khataId={id}
      monthParam={sp.month}
      dayParam={sp.day}
    />
  );
}

export default function WorkerKhataPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ month?: string; day?: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-4 text-ink-soft">খাতা লোড হচ্ছে...</p>}>
      <WorkerKhataContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
