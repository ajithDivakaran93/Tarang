import { Navigate, Route, Routes } from 'react-router-dom'
import { AdminHomePage } from '@/features/admin/pages/AdminHomePage'
import { AuthenticationPage } from '@/features/auth/pages/AuthenticationPage'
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
        <Route path="auth/*" element={<AuthenticationPage />} />
        <Route path="participant/*" element={<ParticipantHomePage />} />
        <Route path="company/*" element={<CompanyHomePage />} />
        <Route path="volunteer/*" element={<VolunteerHomePage />} />
        <Route path="judge/*" element={<JudgeHomePage />} />
        <Route path="admin/*" element={<AdminHomePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
