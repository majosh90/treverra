import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";

export default function AdminPostEdit() {
  const { id } = useParams<{ id: string }>();

  return (
    <AdminLayout>
      <div className="space-y-6">
        <Button asChild variant="ghost" className="h-11 -ml-2">
          <Link to="/admin/posts">
            <ArrowLeft className="h-4 w-4" />
            Back to posts
          </Link>
        </Button>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Edit post
          </h1>
          <p className="text-sm text-muted-foreground">
            Editing post <code className="font-mono">{id}</code>. Full edit view
            coming in Phase A4.
          </p>
        </div>
      </div>
    </AdminLayout>
  );
}
