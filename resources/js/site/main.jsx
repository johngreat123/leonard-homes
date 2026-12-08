import '../../css/site.css';
import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { BASE } from '../shared/api';
import { SiteProvider } from './SiteContext';
import Layout from './Layout';
import Home from './pages/Home';

// Other pages load on demand, so the homepage downloads as little as possible
const About = lazy(() => import('./pages/About'));
const Properties = lazy(() => import('./pages/Properties'));
const Property = lazy(() => import('./pages/Property'));
const Page = lazy(() => import('./pages/Page'));
const Preview = lazy(() => import('./pages/Preview'));
const NotFound = lazy(() => import('./pages/NotFound'));
const TourPayment = lazy(() => import('./pages/TourPayment'));

const Loading = () => <div className="container" style={{ padding: '80px 0' }}><div className="skeleton" style={{ minHeight: 320 }} /></div>;

function App() {
  return (
    <Routes>
      <Route path="/preview" element={<Suspense fallback={null}><Preview /></Suspense>} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="/about" element={<Suspense fallback={<Loading />}><About /></Suspense>} />
        <Route path="/properties" element={<Suspense fallback={<Loading />}><Properties /></Suspense>} />
        <Route path="/property/:id" element={<Suspense fallback={<Loading />}><Property /></Suspense>} />
        <Route path="/p/:slug" element={<Suspense fallback={<Loading />}><Page /></Suspense>} />
        <Route path="/tour/payment" element={<Suspense fallback={<Loading />}><TourPayment /></Suspense>} />
        {['privacy', 'cookies', 'terms'].map(s => <Route key={s} path={`/${s}`} element={<Suspense fallback={<Loading />}><Page /></Suspense>} />)}
        <Route path="*" element={<Suspense fallback={<Loading />}><NotFound /></Suspense>} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={BASE || '/'}>
      <SiteProvider><App /></SiteProvider>
    </BrowserRouter>
  </StrictMode>
);
