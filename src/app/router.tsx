import { Navigate, Route, Routes } from 'react-router-dom'
import { AdminHomePage } from '@/features/admin/pages/AdminHomePage'
import { AuthenticationPage } from '@/features/auth/pages/AuthenticationPage'
import { AccountUnavailablePage } from '@/features/auth/pages/AccountUnavailablePage'
import { ProfileCompletionPage } from '@/features/auth/pages/ProfileCompletionPage'
import { AuthRoute } from '@/features/auth/components/AuthRoute'
import { ProfileRoute } from '@/features/auth/components/ProfileRoute'
import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute'
import { CompanyHomePage } from '@/features/company/pages/CompanyHomePage'
import { JudgeHomePage } from '@/features/judging/pages/JudgeHomePage'
import { ParticipantHomePage } from '@/features/participant/pages/ParticipantHomePage'
import { PublicHomePage } from '@/features/public/pages/PublicHomePage'
import { VolunteerHomePage } from '@/features/volunteer/pages/VolunteerHomePage'
import { AppLayout } from '@/shared/layouts/AppLayout'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<PublicHomePage />} />
        <Route path="auth/*" element={<AuthRoute><AuthenticationPage /></AuthRoute>} />
        <Route path="profile" element={<ProfileRoute><ProfileCompletionPage /></ProfileRoute>} />
        <Route path="account-unavailable" element={<AccountUnavailablePage />} />
        <Route path="participant/*" element={<ProtectedRoute><ParticipantHomePage /></ProtectedRoute>} />
        <Route path="company/*" element={<ProtectedRoute><CompanyHomePage /></ProtectedRoute>} />
        <Route path="volunteer/*" element={<ProtectedRoute><VolunteerHomePage /></ProtectedRoute>} />
        <Route path="judge/*" element={<ProtectedRoute><JudgeHomePage /></ProtectedRoute>} />
        <Route path="admin/*" element={<ProtectedRoute><AdminHomePage /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
