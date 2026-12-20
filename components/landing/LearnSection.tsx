import { Cover, Print } from "@/components/learn/Print";
import { lessons, lessonUrl, minutes, research, stamp } from "@/lib/learn";

// Keep the front page small even as the library grows. Resolve the editorial
// picks from the catalog, filling a retired slot with the next available guide.
const picks = ["ai-agent-data", "how-x402-works", "agent-adoption"];
const catalog = new Map(lessons.map(lesson => [lesson.id, lesson]));
const guides = [...new Set([...picks, ...catalog.keys()])]
  .flatMap(id => catalog.get(id) ?? [])
  .slice(0, picks.length);

function Arrow() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none"
      stroke="currentColor" strokeWidth="1.55">
      <path d="M2 10h15m-6-6 6 6-6 6" />
    </svg>
  );
}

export function LearnSection() {
  return (
    <section id="learn" className="reading wrap" aria-labelledby="reading-title">
      <div className="heading">
        <h2 id="reading-title">Learn<span>.</span></h2>
        <div className="reading-links">
          <a className="plain" href="/research">Research <Arrow /></a>
          <a className="plain" href="/learn">All guides <Arrow /></a>
        </div>
      </div>
      <div className="reading-layout">
        <a className="reading-study" href={research.path}>
          <div className="reading-meta">
            Original research <time dateTime={research.date}>{stamp(research.date)}</time>
          </div>
          <h3>{research.headline[0]} <em>{research.headline[1]}</em></h3>
          <div className="reading-illustration"><Cover compact /></div>
          <span className="reading-action">Read the study <Arrow /></span>
        </a>
        <ul className="reading-guides" aria-label="Selected guides">
          {guides.map(lesson => (
            <li key={lesson.id}>
              <a href={lessonUrl(lesson)}>
                <div className={"lab-tile " + lesson.art}><Print art={lesson.art} /></div>
                <div>
                  <div className="reading-meta">{lesson.topic} <span>{minutes(lesson)} min read</span></div>
                  <h3>{lesson.title}</h3>
                </div>
                <Arrow />
              </a>
            </li>
          ))}
        </ul>
      </div>
      <a href="/research/ucp-adoption" className="reading-new">
        <span className="reading-meta">Original research · Dec 19, 2026</span>
        <strong>Is UCP adoption slowing?</strong><span>Check 24 weeks of web scans</span><Arrow />
      </a>
    </section>
  );
}
