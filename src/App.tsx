import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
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

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route
              path="/admin"
              element={
                <AdminGate>
                  <Navigate to="/admin/posts" replace />
                </AdminGate>
              }
            />
            <Route
              path="/admin/posts"
              element={
                <AdminGate>
                  <AdminPostsList />
                </AdminGate>
              }
            />
            <Route
              path="/admin/posts/:id"
              element={
                <AdminGate>
                  <AdminPostEdit />
                </AdminGate>
              }
            />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
