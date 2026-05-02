import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";

export default function AdminHome() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/admin/login", { replace: true });
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Admin</h1>
          <p className="text-sm text-muted-foreground">
            Welcome, <span className="font-medium text-foreground">{user?.email}</span>.
            Post management coming in Phase A3.
          </p>
        </div>
        <Button variant="outline" className="h-11" onClick={handleSignOut}>
          Sign out
        </Button>
      </div>
    </AdminLayout>
  );
}
