import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell.tsx';
import { AnalyticsPage } from './pages/AnalyticsPage.tsx';
import { DataSchemaPage } from './pages/DataSchemaPage.tsx';
import { LiveWorkspacePage } from './pages/LiveWorkspacePage.tsx';
import { PlatformsPage } from './pages/PlatformsPage.tsx';
import { SearchKeywordsPage } from './pages/SearchKeywordsPage.tsx';
import { UseCasesPage } from './pages/UseCasesPage.tsx';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/platforms" replace />} />
        <Route
          path="/search-keywords"
          element={
            <AppShell>
              <SearchKeywordsPage />
            </AppShell>
          }
        />
        <Route
          path="/platforms"
          element={
            <AppShell>
              <PlatformsPage />
            </AppShell>
          }
        />
        <Route
          path="/platforms/:slug"
          element={
            <AppShell>
              <PlatformsPage />
            </AppShell>
          }
        />
        <Route
          path="/platforms/:slug/data-schema"
          element={
            <AppShell>
              <DataSchemaPage />
            </AppShell>
          }
        />
        <Route
          path="/platforms/:slug/use-cases"
          element={
            <AppShell>
              <UseCasesPage />
            </AppShell>
          }
        />
        <Route
          path="/workspace/live"
          element={
            <AppShell>
              <LiveWorkspacePage />
            </AppShell>
          }
        />
        <Route
          path="/analytics"
          element={
            <AppShell>
              <AnalyticsPage />
            </AppShell>
          }
        />
        <Route path="*" element={<Navigate to="/platforms" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
