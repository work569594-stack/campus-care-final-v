import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { ComplaintBoxWidget } from '@/src/components/ComplaintBoxWidget';
import { CustomCursor } from '@/src/components/CustomCursor';
import { Footer } from '@/src/components/Footer';
import { Navbar } from '@/src/components/Navbar';
import { ProtectedRoute } from '@/src/components/ProtectedRoute';
import { SupabaseBanner } from '@/src/components/SupabaseBanner';
import { ScrollProgressBar } from '@/src/components/motion/ScrollProgressBar';
import { DemoBanner } from '@/src/components/ui/DemoBanner';
import { AuthProvider } from '@/src/context/AuthContext';
import { DemoProvider } from '@/src/context/DemoContext';
import { LenisProvider, useSmoothScroll } from '@/src/context/LenisContext';
import { SoundProvider } from '@/src/context/SoundContext';
import { ToastProvider } from '@/src/context/ToastContext';
import { AdminDashboardPage } from '@/src/pages/AdminDashboardPage';
import { AdminLoginPage } from '@/src/pages/AdminLoginPage';
import { Campus3DPage } from '@/src/pages/Campus3DPage';
import { DemoSelectorPage } from '@/src/pages/DemoSelectorPage';
import { DemoWorkspacePage } from '@/src/pages/DemoWorkspacePage';
import { FacultyDashboardPage } from '@/src/pages/FacultyDashboardPage';
import { LandingPage } from '@/src/pages/LandingPage';
import { NotFoundPage } from '@/src/pages/NotFoundPage';
import { PendingApprovalPage } from '@/src/pages/PendingApprovalPage';
import { RegisterRequestPage } from '@/src/pages/RegisterRequestPage';
import { ReportPage } from '@/src/pages/ReportPage';
import { StudentDashboardPage } from '@/src/pages/StudentDashboardPage';
import { StudentLoginPage } from '@/src/pages/StudentLoginPage';
import { TrackPage } from '@/src/pages/TrackPage';
import { WorkerDashboardPage } from '@/src/pages/WorkerDashboardPage';
import { WorkerLoginPage } from '@/src/pages/WorkerLoginPage';

function getRouteGroupKey(pathname: string): string {
  if (pathname === '/admin' || (pathname.startsWith('/admin/') && pathname !== '/admin/login')) {
    return '/admin';
  }
  if (pathname === '/worker' || (pathname.startsWith('/worker/') && pathname !== '/worker/login')) {
    return '/worker';
  }
  if (pathname === '/student' || pathname.startsWith('/student/')) {
    return '/student';
  }
  if (pathname === '/faculty' || pathname.startsWith('/faculty/')) {
    return '/faculty';
  }
  if (pathname === '/demo/student' || pathname.startsWith('/demo/student/')) {
    return '/demo/student';
  }
  if (pathname === '/demo/faculty' || pathname.startsWith('/demo/faculty/')) {
    return '/demo/faculty';
  }
  if (pathname === '/demo/admin' || pathname.startsWith('/demo/admin/')) {
    return '/demo/admin';
  }
  return pathname;
}

function AnimatedRoutes() {
  const location = useLocation();
  const { refreshScroll } = useSmoothScroll();
  const routeGroupKey = getRouteGroupKey(location.pathname);
  const isAdminRoute = location.pathname.startsWith('/admin') && location.pathname !== '/admin/login';
  const isWorkerRoute = location.pathname.startsWith('/worker') && location.pathname !== '/worker/login';
  const isFacultyRoute = location.pathname.startsWith('/faculty');
  const isStudentRoute = location.pathname.startsWith('/student');
  const isDemoRoute = location.pathname.startsWith('/demo');
  const is3DRoute = location.pathname === '/campus-3d';
  const isLandingRoute = location.pathname === '/';
  const isWorkspaceRoute =
    isAdminRoute || isWorkerRoute || isFacultyRoute || isStudentRoute || isDemoRoute || is3DRoute;

  return (
    <div className="min-h-screen flex flex-col bg-[#000000] text-[#FBF3EC]">
      <ScrollProgressBar />
      <Navbar />
      <DemoBanner />
      <SupabaseBanner />

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={routeGroupKey}
            initial={
              is3DRoute || isLandingRoute
                ? { opacity: 0 }
                : { opacity: 0, y: 8, filter: 'blur(4px)' }
            }
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={is3DRoute || isLandingRoute ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onAnimationComplete={() => {
              refreshScroll();
            }}
          >
            <Routes location={location}>
              <Route path="/" element={<LandingPage />} />
              <Route
                path="/report"
                element={
                  <ProtectedRoute requireApproved>
                    <ReportPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/track" element={<TrackPage />} />
              <Route path="/campus-3d" element={<Campus3DPage />} />
              <Route path="/login" element={<StudentLoginPage />} />
              <Route path="/register" element={<RegisterRequestPage />} />
              <Route path="/pending-approval" element={<PendingApprovalPage />} />

              {/* Isolated Demo Mode */}
              <Route path="/demo" element={<DemoSelectorPage />} />
              <Route path="/demo/student" element={<DemoWorkspacePage role="student" />} />
              <Route path="/demo/student/:section" element={<DemoWorkspacePage role="student" />} />
              <Route path="/demo/faculty" element={<DemoWorkspacePage role="faculty" />} />
              <Route path="/demo/faculty/:section" element={<DemoWorkspacePage role="faculty" />} />
              <Route path="/demo/admin" element={<DemoWorkspacePage role="admin" />} />
              <Route path="/demo/admin/:section" element={<DemoWorkspacePage role="admin" />} />

              {/* Student Portal */}
              <Route
                path="/student"
                element={
                  <ProtectedRoute requireApproved>
                    <StudentDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student/:section"
                element={
                  <ProtectedRoute requireApproved>
                    <StudentDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Faculty Portal */}
              <Route
                path="/faculty"
                element={
                  <ProtectedRoute requireFaculty>
                    <FacultyDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/faculty/:section"
                element={
                  <ProtectedRoute requireFaculty>
                    <FacultyDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Worker Portal */}
              <Route path="/worker/login" element={<WorkerLoginPage />} />
              <Route
                path="/worker/*"
                element={
                  <ProtectedRoute requireWorker>
                    <WorkerDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin Portal */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requireAdmin>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/:section"
                element={
                  <ProtectedRoute requireAdmin>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>

      {!isWorkspaceRoute && !isLandingRoute && <Footer />}
      {!isWorkspaceRoute && <ComplaintBoxWidget />}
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
                <DemoProvider>
                  <CustomCursor />
                  <AnimatedRoutes />
                </DemoProvider>
              </AuthProvider>
            </ToastProvider>
          </SoundProvider>
        </LenisProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
