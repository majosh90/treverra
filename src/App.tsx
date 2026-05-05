import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.tsx";
import NotFound from "./pages/NotFound.tsx";
import AdminLogin from "./pages/admin/AdminLogin.tsx";
import AdminPostsList from "./pages/admin/AdminPostsList.tsx";
import AdminPostEdit from "./pages/admin/AdminPostEdit.tsx";
import { AuthProvider } from "./contexts/AuthContext";
import { AdminGate } from "./components/admin/AdminGate";
import type { ReactNode } from "react";

const queryClient = new QueryClient();

// AuthProvider must wrap every route so children can consume useAuth().
// With a data router, the simplest pattern is a layout route whose element
// renders the provider + an Outlet.
import { Outlet } from "react-router-dom";

function AuthLayout() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}

const gated = (node: ReactNode) => <AdminGate>{node}</AdminGate>;

const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: "/", element: <Index /> },
      { path: "/admin/login", element: <AdminLogin /> },
      { path: "/admin", element: gated(<Navigate to="/admin/posts" replace />) },
      { path: "/admin/posts", element: gated(<AdminPostsList />) },
      { path: "/admin/posts/:id", element: gated(<AdminPostEdit />) },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <RouterProvider router={router} />
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
