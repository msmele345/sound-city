import { Suspense } from "react";

import { AdminCatalog } from "@/components/admin/catalog/admin-catalog";
import { LoadingRows } from "@/components/ui/loading-rows";

export default function AdminPage() {
  return (
    <Suspense fallback={<LoadingRows label="Loading catalog" variant="compact" />}>
      <AdminCatalog />
    </Suspense>
  );
}
