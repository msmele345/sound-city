import { Suspense } from "react";

import { AdminReviewQueue } from "@/components/admin/review/admin-review-queue";
import { LoadingRows } from "@/components/ui/loading-rows";

export default function AdminReviewQueuePage() {
  return (
    <Suspense fallback={<LoadingRows label="Loading review queue" variant="compact" />}>
      <AdminReviewQueue />
    </Suspense>
  );
}
