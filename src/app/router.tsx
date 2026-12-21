import { AdminRegistrationsPage } from '@/features/admin/pages/AdminRegistrationsPage'
import { Navigate, Route, Routes } from 'react-router-dom'
import { LegacyAdminRegistrationsRedirect } from '@/features/admin/components/LegacyAdminRegistrationsRedirect'
import { AdminLayout } from '@/features/admin/components/AdminLayout'
import { AdminRoute } from '@/features/admin/components/AdminRoute'
import { AdminHomePage } from '@/features/admin/pages/AdminHomePage'
import { AuthenticationPage } from '@/features/auth/pages/AuthenticationPage'
import { AccountUnavailablePage } from '@/features/auth/pages/AccountUnavailablePage'
import { ProfileCompletionPage } from '@/features/auth/pages/ProfileCompletionPage'
import { AuthRoute } from '@/features/auth/components/AuthRoute'
import { ProfileRoute } from '@/features/auth/components/ProfileRoute'
import { ProtectedRoute } from '@/features/auth/components/ProtectedRoute'
import { CompanyHomePage } from '@/features/company/pages/CompanyHomePage'
import { CompanyCreatePage } from '@/features/company/pages/CompanyCreatePage'
import { CompanyEditPage } from '@/features/company/pages/CompanyEditPage'
import { CompanyListPage } from '@/features/company/pages/CompanyListPage'
import { CompanyOnboardingPage } from '@/features/companyPortal/pages/CompanyOnboardingPage'
import { CompanyDashboardPage } from '@/features/companyPortal/pages/CompanyDashboardPage'
import { AcceptCompanyInvitationPage } from '@/features/companyPortal/pages/AcceptCompanyInvitationPage'
import { AdminCompanyAccountsPage } from '@/features/companyPortal/pages/AdminCompanyAccountsPage'
import { EditionCreatePage } from '@/features/editions/pages/EditionCreatePage'
import { EditionEditPage } from '@/features/editions/pages/EditionEditPage'
import { EditionListPage } from '@/features/editions/pages/EditionListPage'
import { EditionDiscoveryPage } from '@/features/editions/pages/EditionDiscoveryPage'
import { EditionDetailPage } from '@/features/editions/pages/EditionDetailPage'
import { AdminEventCreatePage } from '@/features/events/pages/AdminEventCreatePage'
import { AdminEventEditPage } from '@/features/events/pages/AdminEventEditPage'
import { AdminEventListPage } from '@/features/events/pages/AdminEventListPage'
import { PublicEventDetailPage } from '@/features/events/pages/PublicEventDetailPage'
import { PublicEventDirectoryPage } from '@/features/events/pages/PublicEventDirectoryPage'
import { PublicEventListPage } from '@/features/events/pages/PublicEventListPage'
import { EventRegistrationPage } from '@/features/registrations/pages/EventRegistrationPage'
import { EventRegistrationDetailPage } from '@/features/registrations/pages/EventRegistrationDetailPage'
import { RegistrationCartPage } from '@/features/registrations/pages/RegistrationCartPage'
import { MyEventRegistrationsPage } from '@/features/registrations/pages/MyEventRegistrationsPage'
import { AdminCompanyRequestsPage } from '@/features/membership/pages/AdminCompanyRequestsPage'
import { EditionRegistrationEntryPage } from '@/features/membership/pages/EditionRegistrationEntryPage'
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
        <Route path="events" element={<PublicEventDirectoryPage />} />
        <Route path="events/:editionId/:eventId" element={<PublicEventDetailPage sharedExplorer />} />
        <Route path="editions" element={<EditionDiscoveryPage />} />
        <Route path="editions/:editionId" element={<EditionDetailPage />} />
        <Route path="editions/:editionId/events" element={<PublicEventListPage />} />
        <Route path="editions/:editionId/events/:eventId" element={<PublicEventDetailPage />} />
        <Route path="editions/:editionId/events/:eventId/register" element={<ProtectedRoute preserveCurrentPath><EventRegistrationPage /></ProtectedRoute>} />
        <Route path="editions/:editionId/register" element={<EditionRegistrationEntryPage />} />
        <Route path="login" element={<Navigate to="/auth" replace />} />
        <Route path="auth/*" element={<AuthRoute><AuthenticationPage /></AuthRoute>} />
        <Route path="profile" element={<ProfileRoute><ProfileCompletionPage /></ProfileRoute>} />
        <Route path="account-unavailable" element={<AccountUnavailablePage />} />
        <Route path="participant/*" element={<ProtectedRoute><ParticipantHomePage /></ProtectedRoute>} />
        <Route path="participant/editions/:editionId/cart" element={<ProtectedRoute><RegistrationCartPage /></ProtectedRoute>} />
        <Route path="participant/editions/:editionId/events" element={<ProtectedRoute><MyEventRegistrationsPage /></ProtectedRoute>} />
        <Route path="participant/editions/:editionId/registrations/:registrationId" element={<ProtectedRoute><EventRegistrationDetailPage /></ProtectedRoute>} />
        <Route path="company/*" element={<ProtectedRoute preserveCurrentPath><CompanyHomePage /></ProtectedRoute>} />
        <Route path="company/editions/:editionId/onboarding" element={<ProtectedRoute preserveCurrentPath><CompanyOnboardingPage /></ProtectedRoute>} />
        <Route path="company/editions/:editionId" element={<ProtectedRoute preserveCurrentPath><CompanyDashboardPage /></ProtectedRoute>} />
        <Route path="company/invitations/:token" element={<ProtectedRoute preserveCurrentPath><AcceptCompanyInvitationPage /></ProtectedRoute>} />
        <Route path="volunteer/*" element={<ProtectedRoute><VolunteerHomePage /></ProtectedRoute>} />
        <Route path="judge/*" element={<ProtectedRoute><JudgeHomePage /></ProtectedRoute>} />
        <Route path="admin" element={<ProtectedRoute><AdminRoute><AdminLayout /></AdminRoute></ProtectedRoute>}>
          <Route index element={<AdminHomePage />} />
          <Route path="registrations" element={<LegacyAdminRegistrationsRedirect />} />
          <Route path="editions" element={<EditionListPage />} />
          <Route path="editions/new" element={<EditionCreatePage />} />
          <Route path="editions/:editionId" element={<EditionEditPage />} />
          <Route path="editions/:editionId/registrations" element={<AdminRegistrationsPage />} />
          <Route path="editions/:editionId/events" element={<AdminEventListPage />} />
          <Route path="editions/:editionId/events/new" element={<AdminEventCreatePage />} />
          <Route path="editions/:editionId/events/:eventId" element={<AdminEventEditPage />} />
          <Route path="editions/:editionId/company-requests" element={<AdminCompanyRequestsPage />} />
          <Route path="editions/:editionId/company-accounts" element={<AdminCompanyAccountsPage />} />
          <Route path="companies" element={<CompanyListPage />} />
          <Route path="companies/new" element={<CompanyCreatePage />} />
          <Route path="companies/:companyId" element={<CompanyEditPage />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
