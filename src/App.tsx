import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  RouterProvider,
} from "react-router-dom";
import type { ReactNode } from "react";
import { HelmetProvider } from "react-helmet-async";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.tsx";
import NotFound from "./pages/NotFound.tsx";
import SignIn from "./pages/SignIn.tsx";
import Account from "./pages/Account.tsx";
import Onboarding from "./pages/Onboarding.tsx";
import AdminLogin from "./pages/admin/AdminLogin.tsx";
import AdminPostsList from "./pages/admin/AdminPostsList.tsx";
import AdminPostEdit from "./pages/admin/AdminPostEdit.tsx";
import AdminCalendar from "./pages/admin/AdminCalendar.tsx";
import AdminDemand from "./pages/admin/AdminDemand.tsx";
import BlogList from "./pages/blog/BlogList.tsx";
import BlogPost from "./pages/blog/BlogPost.tsx";
import Confirm from "./pages/Confirm.tsx";
import { AuthProvider } from "./contexts/AuthContext";
import { AdminGate } from "./components/admin/AdminGate";
import { RequireAuth } from "./components/auth/RequireAuth";
import { AnalyticsTracker } from "./hooks/useAnalytics";

const queryClient = new QueryClient();

function AuthLayout() {
  return (
    <AuthProvider>
      <AnalyticsTracker />
      <Outlet />
    </AuthProvider>
  );
}

const gated = (node: ReactNode) => <AdminGate>{node}</AdminGate>;
const authed = (node: ReactNode) => <RequireAuth>{node}</RequireAuth>;

const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: "/", element: <Index /> },
      { path: "/blog", element: <BlogList /> },
      { path: "/blog/:slug", element: <BlogPost /> },
      { path: "/confirm", element: <Confirm /> },
      { path: "/signin", element: <SignIn /> },
      { path: "/account", element: authed(<Account />) },
      { path: "/onboarding", element: authed(<Onboarding />) },
      { path: "/admin/login", element: <AdminLogin /> },
      { path: "/admin", element: gated(<Navigate to="/admin/posts" replace />) },
      { path: "/admin/posts", element: gated(<AdminPostsList />) },
      { path: "/admin/posts/:id", element: gated(<AdminPostEdit />) },
      { path: "/admin/calendar", element: gated(<AdminCalendar />) },
      { path: "/admin/demand", element: gated(<AdminDemand />) },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

const App = () => (
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <RouterProvider router={router} />
      </TooltipProvider>
    </QueryClientProvider>
  </HelmetProvider>
);

export default App;
