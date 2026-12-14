import { HeaderSection } from "@/components/landing/HeaderSection";
import { FooterSection } from "@/components/landing/FooterSection";

export default function NotFound(){
  return (
    <>
      <HeaderSection />
      <main id="overview" className="ae-route-page">
        <section className="ae-route-hero">
          <div>
            <div className="ae-route-kicker">404</div>
            <h1>Page not found</h1>
            <p>Browse the published editions or return to the homepage.</p>
            <div className="mt-8 flex gap-6"><a className="ae-hero-cta" href="/reports">Monthly reports</a><a className="ae-route-home-link" href="/">Home →</a></div>
          </div>
        </section>
      </main>
      <FooterSection />
    </>
  );
}
