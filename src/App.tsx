import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { UIProvider } from './contexts/UIContext';
import { FavoritesProvider } from './contexts/FavoritesContext';
import { SiteLayout, ScrollToTop } from './components/layout/SiteLayout';
import { PublicLayout } from './components/layout/PublicLayout';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { AdminLayout } from './components/layout/AdminLayout';
import { Spinner } from './components/ui/bits';

import Home from './pages/Home';

const Properties = lazy(() => import('./pages/Properties'));
const PropertyDetails = lazy(() => import('./pages/PropertyDetails'));
const PublicProfile = lazy(() => import('./pages/PublicProfile'));
const Agents = lazy(() => import('./pages/Agents'));
const Compare = lazy(() => import('./pages/Compare'));
const Tools = lazy(() => import('./pages/Tools'));
const Projects = lazy(() => import('./pages/Projects'));
const AreaGuides = lazy(() => import('./pages/AreaGuides'));
const PriceIndex = lazy(() => import('./pages/PriceIndex'));
const AboutUs = lazy(() => import('./pages/AboutUs'));
const ContactUs = lazy(() => import('./pages/ContactUs'));
const Faq = lazy(() => import('./pages/Faq'));
const Terms = lazy(() => import('./pages/Terms'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Blog = lazy(() => import('./pages/Blog'));
const BlogPost = lazy(() => import('./pages/BlogPost'));
const CustomPage = lazy(() => import('./pages/CustomPage'));
const Analytics = lazy(() => import('./pages/dashboard/Analytics'));
const AdminContent = lazy(() => import('./pages/admin/AdminContent'));
const AdminRequests = lazy(() => import('./pages/admin/AdminRequests'));
const AdminActivity = lazy(() => import('./pages/admin/AdminActivity'));
const NotFound = lazy(() => import('./pages/NotFound'));

const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'));

const DashboardOverview = lazy(() => import('./pages/dashboard/DashboardOverview'));
const PropertyForm = lazy(() => import('./pages/dashboard/PropertyForm'));
const MyProperties = lazy(() => import('./pages/dashboard/MyProperties'));
const UserFavorites = lazy(() => import('./pages/dashboard/UserFavorites'));
const SavedSearches = lazy(() => import('./pages/dashboard/SavedSearches'));
const UserInquiries = lazy(() => import('./pages/dashboard/UserInquiries'));
const ProfileSettings = lazy(() => import('./pages/dashboard/ProfileSettings'));

const AdminLogin = lazy(() => import('./pages/admin/AdminLogin'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminProperties = lazy(() => import('./pages/admin/AdminProperties'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const AdminLocations = lazy(() => import('./pages/admin/AdminLocations'));
const AdminReports = lazy(() => import('./pages/admin/AdminReports'));
const AdminMessages = lazy(() => import('./pages/admin/AdminMessages'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));
const AdminProjects = lazy(() => import('./pages/admin/AdminProjects'));

function App() {
    return (
        <BrowserRouter>
            <AuthProvider>
                <UIProvider>
                    <FavoritesProvider>
                        <ScrollToTop />
                        <Suspense fallback={<Spinner />}>
                            <Routes>
                                <Route element={<SiteLayout />}>
                                    <Route path="/" element={<Home />} />
                                    <Route path="/properties" element={<Properties />} />
                                    <Route path="/properties/:id" element={<PropertyDetails />} />
                                    <Route path="/users/:id" element={<PublicProfile />} />
                                    <Route path="/agents" element={<Agents />} />
                                    <Route path="/compare" element={<Compare />} />
                                    <Route path="/tools" element={<Tools />} />
                                    <Route path="/projects" element={<Projects />} />
                                    <Route path="/area-guides" element={<AreaGuides />} />
                                    <Route path="/price-index" element={<PriceIndex />} />
                                    <Route path="/about" element={<AboutUs />} />
                                    <Route path="/contact" element={<ContactUs />} />
                                    <Route path="/advertise" element={<Navigate to="/contact" replace />} />
                                    <Route path="/faq" element={<Faq />} />
                                    <Route path="/terms" element={<Terms />} />
                                    <Route path="/privacy" element={<Privacy />} />
                                    <Route path="/pages/:slug" element={<CustomPage />} />
                                    <Route path="/blog" element={<Blog />} />
                                    <Route path="/blog/:slug" element={<BlogPost />} />
                                    <Route path="/reset-password" element={<ResetPassword />} />
                                    <Route element={<PublicLayout />}>
                                        <Route path="/login" element={<Login />} />
                                        <Route path="/register" element={<Register />} />
                                        <Route path="/forgot-password" element={<ForgotPassword />} />
                                    </Route>
                                    <Route path="*" element={<NotFound />} />
                                </Route>

                                <Route path="/admin/login" element={<AdminLogin />} />

                                <Route path="/dashboard" element={<DashboardLayout />}>
                                    <Route index element={<DashboardOverview />} />
                                    <Route path="properties" element={<MyProperties />} />
                                    <Route path="add-property" element={<PropertyForm />} />
                                    <Route path="properties/edit/:id" element={<PropertyForm />} />
                                    <Route path="favorites" element={<UserFavorites />} />
                                    <Route path="searches" element={<SavedSearches />} />
                                    <Route path="inquiries" element={<UserInquiries />} />
                                    <Route path="profile" element={<ProfileSettings />} />
                                    <Route path="analytics" element={<Analytics />} />
                                </Route>

                                <Route path="/admin" element={<AdminLayout />}>
                                    <Route index element={<AdminDashboard />} />
                                    <Route path="properties" element={<AdminProperties key="all" />} />
                                    <Route path="properties/pending" element={<AdminProperties key="pending" initialFilter="pending" />} />
                                    <Route path="properties/edit/:id" element={<PropertyForm />} />
                                    <Route path="users" element={<AdminUsers />} />
                                    <Route path="locations" element={<AdminLocations />} />
                                    <Route path="projects" element={<AdminProjects />} />
                                    <Route path="reports" element={<AdminReports />} />
                                    <Route path="messages" element={<AdminMessages />} />
                                    <Route path="settings" element={<AdminSettings />} />
                                    <Route path="add-property" element={<PropertyForm />} />
                                    <Route path="activity" element={<AdminActivity />} />
                                    <Route path="analytics" element={<Analytics />} />
                                    {(['claims', 'reviews'] as const).map(kind => <Route key={kind} path={kind} element={<AdminRequests key={kind} kind={kind} />} />)}
                                    {(['pages', 'fields', 'subscribers'] as const).map(type => <Route key={type} path={type} element={<AdminContent key={type} type={type} />} />)}
                                </Route>
                            </Routes>
                        </Suspense>
                    </FavoritesProvider>
                </UIProvider>
            </AuthProvider>
        </BrowserRouter>
    );
}

export default App;
