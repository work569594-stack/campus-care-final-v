import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { ComplaintBoxWidget } from '@/src/components/ComplaintBoxWidget';
import { CustomCursor } from '@/src/components/CustomCursor';
import { Footer } from '@/src/components/Footer';
import { Navbar } from '@/src/components/Navbar';
import { ProtectedRoute } from '@/src/components/ProtectedRoute';
import { SupabaseBanner } from '@/src/components/SupabaseBanner';
import { ScrollProgressBar } from '@/src/components/motion/ScrollProgressBar';
import { AuthProvider } from '@/src/context/AuthContext';
import { LenisProvider, useSmoothScroll } from '@/src/context/LenisContext';
import { SoundProvider } from '@/src/context/SoundContext';
import { ToastProvider } from '@/src/context/ToastContext';
import { AdminDashboardPage } from '@/src/pages/AdminDashboardPage';
import { AdminLoginPage } from '@/src/pages/AdminLoginPage';
import { Campus3DPage } from '@/src/pages/Campus3DPage';
import { LandingPage } from '@/src/pages/LandingPage';
import { ReportPage } from '@/src/pages/ReportPage';
import { StudentLoginPage } from '@/src/pages/StudentLoginPage';
import { TrackPage } from '@/src/pages/TrackPage';
import { WorkerDashboardPage } from '@/src/pages/WorkerDashboardPage';
import { WorkerLoginPage } from '@/src/pages/WorkerLoginPage';

function AnimatedRoutes() {
  const location = useLocation();
  const { refreshScroll } = useSmoothScroll();
  const isAdminRoute = location.pathname.startsWith('/admin') && location.pathname !== '/admin/login';
  const isWorkerRoute = location.pathname.startsWith('/worker') && location.pathname !== '/worker/login';
  const is3DRoute = location.pathname === '/campus-3d';

  return (
    <div className="min-h-screen flex flex-col bg-[#05070D] bg-campus-aurora bg-campus-grid">
      <ScrollProgressBar />
      <Navbar />
      <SupabaseBanner />

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={is3DRoute ? { opacity: 0 } : { opacity: 0, y: 8, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={is3DRoute ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onAnimationComplete={() => {
              refreshScroll();
            }}
          >
            <Routes location={location}>
              <Route path="/" element={<LandingPage />} />
              <Route
                path="/report"
                element={
                  <ProtectedRoute>
                    <ReportPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/track" element={<TrackPage />} />
              <Route path="/campus-3d" element={<Campus3DPage />} />
              <Route path="/login" element={<StudentLoginPage />} />
              <Route path="/worker/login" element={<WorkerLoginPage />} />
              <Route
                path="/worker/*"
                element={
                  <ProtectedRoute requireWorker>
                    <WorkerDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route
                path="/admin/*"
                element={
                  <ProtectedRoute requireAdmin>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>

      {!isAdminRoute && !isWorkerRoute && !is3DRoute && <Footer />}
      {!isAdminRoute && !isWorkerRoute && !is3DRoute && <ComplaintBoxWidget />}
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <LenisProvider>
          <SoundProvider>
            <ToastProvider>
              <AuthProvider>
                <CustomCursor />
                <AnimatedRoutes />
              </AuthProvider>
            </ToastProvider>
          </SoundProvider>
        </LenisProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
