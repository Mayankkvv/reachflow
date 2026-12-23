import { Route, Routes } from 'react-router'
import CampaignPage from './pages/CampaignPage.jsx'
import CampaignsPage from './pages/CampaignsPage.jsx'
import ContactsTabs from './components/ContactsTabs.jsx'
import Layout from './components/Layout.jsx'
import { GuestRoute, ProtectedRoute } from './components/routeGuards.jsx'
import ContactsPage from './pages/ContactsPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import DraftPage from './pages/DraftPage.jsx'
import GmailPage from './pages/GmailPage.jsx'
import HomePage from './pages/HomePage.jsx'
import ImportContactsPage from './pages/ImportContactsPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import RegisterPage from './pages/RegisterPage.jsx'
import ResumesPage from './pages/ResumesPage.jsx'
import ScheduledPage from './pages/ScheduledPage.jsx'
import SendSettingsPage from './pages/SendSettingsPage.jsx'
import StatusPage from './pages/StatusPage.jsx'

export default function App() {
  return (
    <Routes>
      {/* Every page inside this route shares the Layout */}
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="status" element={<StatusPage />} />

        <Route element={<GuestRoute />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="resumes" element={<ResumesPage />} />
          <Route path="gmail" element={<GmailPage />} />
          <Route path="scheduled" element={<ScheduledPage />} />
          <Route path="settings/sending" element={<SendSettingsPage />} />
          <Route path="campaigns" element={<CampaignsPage />} />
          <Route path="campaigns/:id" element={<CampaignPage />} />
          <Route path="campaigns/:id/people/:outreachId" element={<DraftPage />} />
          {/* Both contact pages share the tabs above them */}
          <Route path="contacts" element={<ContactsTabs />}>
            <Route index element={<ContactsPage />} />
            <Route path="import" element={<ImportContactsPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
