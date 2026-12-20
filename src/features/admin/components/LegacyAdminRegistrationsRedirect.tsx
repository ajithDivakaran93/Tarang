import { Navigate, useLocation } from 'react-router-dom'
import { legacyAdminRegistrationDestination } from '../services/adminRegistrationRoutes'

export function LegacyAdminRegistrationsRedirect() {
  const { search } = useLocation()
  return <Navigate to={legacyAdminRegistrationDestination(search)} replace />
}
