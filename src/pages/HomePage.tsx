import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  ClipboardPlus,
  Clock,
  Heart,
  MapPin,
  Menu,
  Phone,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiRequest } from '../services/api.ts';
import { formatTime12h } from '../../shared/appointmentRules.ts';
import { Modal } from '../components/ui/Modal.tsx';

interface PublicDepartment {
  id: number;
  department_code: string;
  name: string;
  description: string | null;
  active_doctors: number;
}

interface PublicOverview {
  hospitalName: string;
  hospitalLocation: string;
  clinicOpenTime: string;
  clinicCloseTime: string;
  lunchBreakStart: string;
  lunchBreakEnd: string;
  activeDoctorsCount: number;
  departments: PublicDepartment[];
}

interface GalleryItem {
  title: string;
  caption: string;
  src: string;
  alt: string;
}

const CEO_OFFICE_PHOTO = '/assets/bekoji_ceo_office.jpg';

const HOSPITAL_GALLERY: GalleryItem[] = [
  {
    title: 'Emergency Entrance',
    caption: 'Bekoji Primary Hospital',
    src: '/assets/gallery_emergency_entrance.jpg',
    alt: 'Emergency Room entrance at Bekoji Primary Hospital',
  },
  {
    title: 'Hospital Grounds',
    caption: 'Bekoji Primary Hospital',
    src: '/assets/gallery_hospital_grounds.jpg',
    alt: 'Hospital buildings and flagpoles on Bekoji Primary Hospital grounds',
  },
  {
    title: 'Hospital Courtyard',
    caption: 'Bekoji Primary Hospital',
    src: '/assets/gallery_hospital_courtyard.jpg',
    alt: 'Paved courtyard and shade trees at Bekoji Primary Hospital',
  },
  {
    title: 'Hospital Garden',
    caption: 'Bekoji Primary Hospital',
    src: '/assets/gallery_hospital_garden.jpg',
    alt: 'Landscaped flower garden inside Bekoji Primary Hospital',
  },
  {
    title: 'Hospital Buildings',
    caption: 'Bekoji Primary Hospital',
    src: '/assets/gallery_hospital_buildings.jpg',
    alt: 'Outpatient clinical buildings at Bekoji Primary Hospital',
  },
  {
    title: 'Hospital Exterior',
    caption: 'Bekoji Primary Hospital',
    src: '/assets/gallery_hospital_exterior.jpg',
    alt: 'Exterior compound and driveway at Bekoji Primary Hospital',
  },
  {
    title: 'Hospital Walkways',
    caption: 'Bekoji Primary Hospital',
    src: '/assets/gallery_hospital_walkways.jpg',
    alt: 'Clean paved walkways connecting clinical wards',
  },
  {
    title: 'Hospital Campus',
    caption: 'Bekoji Primary Hospital',
    src: '/assets/gallery_hospital_campus.jpg',
    alt: 'Green campus walkways and community spaces at Bekoji Primary Hospital',
  },
];

function HospitalCrossMark() {
  return (
    <svg
      viewBox="0 0 40 40"
      className="h-8 w-8 shrink-0 text-[#064E47]"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="20" cy="20" r="16.5" stroke="currentColor" strokeWidth="3" />
      <path d="M17.5 11.5h5v6h6v5h-6v6h-5v-6h-6v-5h6v-6z" fill="currentColor" />
    </svg>
  );
}

export function HomePage() {
  const { user, hospitalName, hospitalLocation, hasPermission } = useAuth();
  const navigate = useNavigate();

  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [servicesModalOpen, setServicesModalOpen] = useState(false);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<{ data: PublicOverview }>('/api/public/overview')
      .then((res) => {
        if (active) setOverview(res.data);
      })
      .catch(() => {
        // Fallback to context defaults if endpoint is temporarily unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const displayName = overview?.hospitalName ?? hospitalName;
  const displayLocation = overview?.hospitalLocation ?? hospitalLocation;
  const departments = overview?.departments ?? [];

  const handleRegisterPatient = () => {
    setMobileMenuOpen(false);
    if (!user) {
      navigate('/login', { state: { from: '/patients/register' } });
      return;
    }
    if (hasPermission('patients.create')) {
      navigate('/patients/register');
      return;
    }
    navigate('/patients');
  };

  const handleBookAppointment = () => {
    setMobileMenuOpen(false);
    if (!user) {
      navigate('/login', { state: { from: '/appointments?book=1' } });
      return;
    }
    if (hasPermission('appointments.create')) {
      navigate('/appointments?book=1');
      return;
    }
    navigate('/appointments');
  };

  return (
    <div id="top" className="min-h-screen bg-[#F6F9F8] text-[#064E47] flex flex-col">
      {/* Compact White Header */}
      <header className="sticky top-0 z-30 border-b border-[#E3EBE8] bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Left: Logo + Name + Tagline */}
          <div className="flex items-center gap-4 lg:gap-6 min-w-0">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2.5 shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087B63]"
            >
              <HospitalCrossMark />
              <span className="flex flex-col leading-[1.08] font-bold tracking-wide text-[#064E47] text-xs sm:text-sm uppercase whitespace-nowrap">
                <span>BEKOJI PRIMARY</span>
                <span>HOSPITAL</span>
              </span>
            </Link>

            <p className="hidden xl:block text-[13px] italic font-medium text-[#064E47] whitespace-nowrap shrink-0">
              Compassion <span aria-hidden="true">•</span> Care <span aria-hidden="true">•</span> Better Health
            </p>
          </div>

          {/* Right: Desktop Navigation + Login */}
          <div className="hidden lg:flex items-center gap-5 shrink-0">
            <nav aria-label="Primary Navigation" className="flex items-center gap-5">
              <a
                href="#top"
                className="inline-flex h-8 items-center justify-center rounded-full bg-[#087B63] px-4 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#064E47] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087B63]"
              >
                Home
              </a>
              <a
                href="#services"
                className="text-xs font-medium text-[#064E47] hover:text-[#087B63] transition-colors whitespace-nowrap shrink-0"
              >
                Services
              </a>
              <a
                href="#about"
                className="text-xs font-medium text-[#064E47] hover:text-[#087B63] transition-colors whitespace-nowrap shrink-0"
              >
                About Us
              </a>
              <button
                type="button"
                onClick={handleBookAppointment}
                className="text-xs font-medium text-[#064E47] hover:text-[#087B63] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Appointment
              </button>
              <a
                href="#contact"
                className="text-xs font-medium text-[#064E47] hover:text-[#087B63] transition-colors whitespace-nowrap shrink-0"
              >
                Contact
              </a>
            </nav>

            <Link
              to={user ? '/dashboard' : '/login'}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#064E47] px-5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#087B63] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087B63]"
            >
              {user ? 'Dashboard' : 'Login'}
            </Link>
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-lg border border-[#DCE6E3] bg-white text-[#064E47] hover:bg-[#F6F9F8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087B63]"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile Navigation"
            className="lg:hidden border-t border-[#E3EBE8] bg-white px-4 py-3 space-y-1.5"
          >
            <p className="px-3 pb-2 text-xs italic font-medium text-[#71817D] border-b border-[#EEF3F1]">
              Compassion • Care • Better Health
            </p>
            <a
              href="#top"
              onClick={() => setMobileMenuOpen(false)}
              className="flex h-11 items-center rounded-lg bg-[#087B63] px-4 text-sm font-semibold text-white"
            >
              Home
            </a>
            <a
              href="#services"
              onClick={() => setMobileMenuOpen(false)}
              className="flex h-11 items-center rounded-lg px-4 text-sm font-medium text-[#064E47] hover:bg-[#F6F9F8]"
            >
              Services
            </a>
            <a
              href="#about"
              onClick={() => setMobileMenuOpen(false)}
              className="flex h-11 items-center rounded-lg px-4 text-sm font-medium text-[#064E47] hover:bg-[#F6F9F8]"
            >
              About Us
            </a>
            <button
              type="button"
              onClick={handleBookAppointment}
              className="flex h-11 w-full items-center rounded-lg px-4 text-left text-sm font-medium text-[#064E47] hover:bg-[#F6F9F8]"
            >
              Appointment
            </button>
            <a
              href="#contact"
              onClick={() => setMobileMenuOpen(false)}
              className="flex h-11 items-center rounded-lg px-4 text-sm font-medium text-[#064E47] hover:bg-[#F6F9F8]"
            >
              Contact
            </a>
            <div className="pt-1.5">
              <Link
                to={user ? '/dashboard' : '/login'}
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-11 w-full items-center justify-center rounded-full bg-[#064E47] px-5 text-sm font-semibold text-white"
              >
                {user ? 'Open Dashboard' : 'Login'}
              </Link>
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section (~380px tall on desktop, ~45% left panel, ~55% right CEO photograph) */}
        <section
          aria-label="Bekoji Primary Hospital Welcome Hero"
          className="relative overflow-hidden bg-[#064E47]"
        >
          {/* Right CEO Office Photograph (Desktop ~55% right side) */}
          <div className="hidden lg:block lg:absolute lg:inset-y-0 lg:left-[43%] lg:right-0">
            <img
              src={CEO_OFFICE_PHOTO}
              alt="Hospital CEO sitting at his desk in his office at Bekoji Primary Hospital"
              className="h-full w-full object-cover object-[50%_18%]"
              referrerPolicy="no-referrer"
            />
          </div>

          {/* Angled Teal Left Panel + Curved/Angled Lime Accent Divider on Desktop */}
          <svg
            viewBox="0 0 1440 420"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="hidden lg:block pointer-events-none absolute inset-0 z-10 h-full w-full"
          >
            <path d="M0 0 H672 Q644 210 616 420 H0 Z" fill="#064E47" />
            <path d="M672 0 H680 Q652 210 624 420 H616 Q644 210 672 0 Z" fill="#B7E35B" />
          </svg>

          {/* Left Content Panel (~45% width on desktop) */}
          <div className="relative z-20 mx-auto max-w-6xl">
            <div className="px-5 py-8 sm:px-6 sm:py-10 lg:w-[45%] lg:h-[420px] lg:px-8 lg:py-8 flex flex-col justify-center">
              <div className="max-w-md">
                <span className="inline-block rounded-full bg-[#087B63] px-4 py-1 text-[11px] font-bold tracking-wider text-white uppercase">
                  WELCOME TO
                </span>

                <h1 className="mt-3.5 text-3xl sm:text-4xl lg:text-[2.45rem] font-bold leading-[1.08] tracking-tight text-white">
                  Bekoji{' '}
                  <br />
                  Primary Hospital
                </h1>

                <p className="mt-2.5 text-lg sm:text-xl italic font-normal text-white/95">
                  Your Health, Our Priority
                </p>

                <p className="mt-3 text-xs sm:text-[13px] font-medium text-white">
                  Compassionate care for every patient.
                </p>
                <p className="mt-0.5 text-xs sm:text-[13px] leading-relaxed text-white/85">
                  Serving Bekoji and surrounding communities
                  <br className="hidden sm:inline" /> with dedication, dignity, and respect.
                </p>

                <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={handleRegisterPatient}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#B7E35B] px-5 text-xs sm:text-sm font-semibold text-[#064E47] whitespace-nowrap shrink-0 transition-colors hover:bg-[#a6d548] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                  >
                    <span>Register Patient</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={handleBookAppointment}
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-white/85 bg-transparent px-5 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#087B63] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                  >
                    Book Appointment
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile & Tablet Stacked CEO Photograph */}
          <div className="lg:hidden">
            <div className="h-1.5 w-full bg-[#B7E35B]" aria-hidden="true" />
            <div className="aspect-[4/3] sm:aspect-[16/9] w-full overflow-hidden bg-[#064E47]">
              <img
                src={CEO_OFFICE_PHOTO}
                alt="Hospital CEO sitting at his desk in his office at Bekoji Primary Hospital"
                className="h-full w-full object-cover object-[50%_22%]"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </section>

        {/* Quick Services Section */}
        <section
          id="services"
          aria-labelledby="quick-services-heading"
          className="bg-[#F6F9F8] py-8 sm:py-10"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
            <h2
              id="quick-services-heading"
              className="text-xl sm:text-2xl font-bold tracking-tight text-[#064E47]"
            >
              How can we help you?
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#71817D]">
              Access essential hospital services quickly and easily.
            </p>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              <button
                type="button"
                onClick={handleRegisterPatient}
                className="group flex items-center gap-3.5 rounded-xl border border-[#DCE6E3] bg-white p-4 sm:p-5 text-left transition-colors hover:border-[#087B63] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087B63] cursor-pointer"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#E7F4EF] text-[#087B63]">
                  <ClipboardPlus className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-[#064E47] group-hover:text-[#087B63] transition-colors">
                    Patient Registration
                  </span>
                  <span className="mt-0.5 block text-xs text-[#71817D]">
                    Register a new patient
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={handleBookAppointment}
                className="group flex items-center gap-3.5 rounded-xl border border-[#DCE6E3] bg-white p-4 sm:p-5 text-left transition-colors hover:border-[#087B63] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087B63] cursor-pointer"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#E7F4EF] text-[#087B63]">
                  <Calendar className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-[#064E47] group-hover:text-[#087B63] transition-colors">
                    Book Appointment
                  </span>
                  <span className="mt-0.5 block text-xs text-[#71817D]">
                    Choose a convenient visit
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setServicesModalOpen(true)}
                className="group flex items-center gap-3.5 rounded-xl border border-[#DCE6E3] bg-white p-4 sm:p-5 text-left transition-colors hover:border-[#087B63] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087B63] cursor-pointer"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#E7F4EF] text-[#087B63]">
                  <Heart className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-[#064E47] group-hover:text-[#087B63] transition-colors">
                    Our Services
                  </span>
                  <span className="mt-0.5 block text-xs text-[#71817D]">
                    Explore hospital services
                  </span>
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Leadership & Commitment Section */}
        <section
          id="about"
          aria-labelledby="leadership-heading"
          className="border-t border-[#E3EBE8] bg-white py-10 sm:py-12"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-6 lg:col-span-7">
              <h2
                id="leadership-heading"
                className="text-xl sm:text-2xl font-bold tracking-tight text-[#064E47]"
              >
                Leadership &amp; Commitment
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#71817D]">
                Dedicated to compassionate care and the Bekoji community.
              </p>

              <h3 className="mt-6 text-sm sm:text-base font-bold text-[#064E47]">
                Hospital Leadership
              </h3>
              <p className="mt-1.5 max-w-md text-xs sm:text-sm leading-relaxed text-[#71817D]">
                Committed to improving health services
                <br className="hidden sm:inline" /> with integrity, care, and responsibility.
              </p>

              <button
                type="button"
                onClick={() => setAboutModalOpen(true)}
                className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#087B63] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#064E47] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087B63] cursor-pointer"
              >
                <span>About the Hospital</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="md:col-span-6 lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-[#DCE6E3] bg-[#F6F9F8]">
                <img
                  src={CEO_OFFICE_PHOTO}
                  alt="Bekoji Primary Hospital leadership in office"
                  className="aspect-[2/1] w-full object-cover object-[50%_52%]"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Hospital Photo Gallery */}
        <section
          aria-labelledby="gallery-heading"
          className="border-t border-[#E3EBE8] bg-[#F6F9F8] py-10 sm:py-12"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
            <h2
              id="gallery-heading"
              className="text-xl sm:text-2xl font-bold tracking-tight text-[#064E47]"
            >
              Our Hospital in Pictures
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#71817D]">
              A closer look at our facilities, grounds, and community.
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-6">
              {HOSPITAL_GALLERY.map((item) => (
                <figure key={item.title} className="group">
                  <div className="overflow-hidden rounded-xl border border-[#DCE6E3] bg-white">
                    <img
                      src={item.src}
                      alt={item.alt}
                      className="aspect-[2.3/1] w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <figcaption className="mt-2">
                    <div className="text-xs sm:text-sm font-bold text-[#064E47]">
                      {item.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#71817D]">
                      {item.caption}
                    </div>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Compact Dark Teal Footer */}
      <footer id="contact" className="bg-[#064E47] py-4 text-white">
        <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
          <p className="font-medium tracking-wide text-white/95">
            BEKOJI PRIMARY HOSPITAL <span aria-hidden="true">•</span> Compassion{' '}
            <span aria-hidden="true">•</span> Care <span aria-hidden="true">•</span> Better Health
          </p>
          <p className="text-white/80 tabular-nums">
            {displayLocation} · Tel: 022 332 1427 / 022 332 1239
          </p>
        </div>
      </footer>

      {/* Outpatient Services Modal */}
      <Modal
        open={servicesModalOpen}
        onClose={() => setServicesModalOpen(false)}
        title="Outpatient Medical Services"
        subtitle={`${departments.length} Active Clinics${overview ? ` · ${overview.activeDoctorsCount} Clinicians` : ''} at ${displayName}`}
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setServicesModalOpen(false)}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-[#DCE6E3] bg-white px-4 text-xs font-semibold text-[#064E47] hover:bg-[#F6F9F8] cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                setServicesModalOpen(false);
                handleBookAppointment();
              }}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#087B63] px-4 text-xs font-semibold text-white hover:bg-[#064E47] cursor-pointer"
            >
              Book Appointment
            </button>
          </>
        }
      >
        {departments.length === 0 ? (
          <p className="text-sm text-[#71817D]">
            Outpatient clinic directory will appear here once departments are configured.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {departments.map((dept, index) => (
              <div
                key={dept.id}
                className="rounded-xl border border-[#DCE6E3] bg-[#F6F9F8] p-4"
              >
                <div className="flex items-center justify-between text-xs text-[#71817D] tabular-nums">
                  <span className="font-bold text-[#087B63]">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span>
                    {dept.active_doctors} {dept.active_doctors === 1 ? 'Clinician' : 'Clinicians'}
                  </span>
                </div>
                <h3 className="mt-1.5 text-sm font-bold text-[#064E47]">{dept.name}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#71817D]">
                  {dept.description || 'Scheduled outpatient consultation and follow-up care.'}
                </p>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* About Hospital & Visiting Hours Modal */}
      <Modal
        open={aboutModalOpen}
        onClose={() => setAboutModalOpen(false)}
        title={`About ${displayName}`}
        subtitle={displayLocation}
        maxWidthClass="max-w-lg"
        footer={
          <button
            type="button"
            onClick={() => setAboutModalOpen(false)}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[#064E47] px-5 text-xs font-semibold text-white hover:bg-[#087B63] cursor-pointer"
          >
            Close
          </button>
        }
      >
        <div className="space-y-5 text-sm text-[#71817D]">
          <p className="leading-relaxed">
            {displayName} provides accessible outpatient medical care, emergency triage, maternal and child health services, and digital patient registration for Bekoji and surrounding Arsi Zone communities.
          </p>

          <div className="rounded-xl border border-[#DCE6E3] bg-[#F6F9F8] p-4">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-[#087B63] uppercase">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>Visiting &amp; Registration Hours</span>
            </div>
            <dl className="mt-3 divide-y divide-[#E3EBE8] text-xs">
              <div className="py-2 flex items-center justify-between gap-4">
                <dt>Monday – Friday</dt>
                <dd className="font-semibold text-[#064E47] tabular-nums">
                  {formatTime12h(overview?.clinicOpenTime ?? '08:00')} –{' '}
                  {formatTime12h(overview?.clinicCloseTime ?? '17:00')}
                </dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-4">
                <dt>Midday Break</dt>
                <dd className="text-[#064E47] tabular-nums">
                  {formatTime12h(overview?.lunchBreakStart ?? '12:30')} –{' '}
                  {formatTime12h(overview?.lunchBreakEnd ?? '13:30')}
                </dd>
              </div>
              <div className="pt-2 flex items-center justify-between gap-4">
                <dt>Saturday Morning</dt>
                <dd className="font-semibold text-[#064E47] tabular-nums">
                  {formatTime12h(overview?.clinicOpenTime ?? '08:00')} – 12:30 PM
                </dd>
              </div>
            </dl>
          </div>

          <div className="space-y-1.5 text-xs">
            <p className="flex items-center gap-2 text-[#064E47]">
              <Phone className="h-3.5 w-3.5 text-[#087B63] shrink-0" aria-hidden="true" />
              <span className="tabular-nums">022 332 1427 · 022 332 1239</span>
            </p>
            <p className="flex items-center gap-2 text-[#064E47]">
              <MapPin className="h-3.5 w-3.5 text-[#087B63] shrink-0" aria-hidden="true" />
              <span>{displayLocation}</span>
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
