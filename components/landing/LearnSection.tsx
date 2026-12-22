import { Print } from "@/components/learn/Print";
import { lessons, lessonUrl, minutes } from "@/lib/learn";
import { ReadingArrow, ReadingHeader } from "./ReadingHeader";

// Keep the front page small even as the library grows. Resolve the editorial
// picks from the catalog, filling a retired slot with the next available guide.
const picks = ["ai-agent-data", "how-x402-works", "agent-adoption"];
const catalog = new Map(lessons.map(lesson => [lesson.id, lesson]));
const guides = [...new Set([...picks, ...catalog.keys()])]
  .flatMap(id => catalog.get(id) ?? [])
  .slice(0, picks.length);

export function LearnSection() {
  return (
    <section id="learn" className="reading wrap" aria-labelledby="learn-title">
      <ReadingHeader title="Learn" link="All guides" href="/learn" id="learn-title" />
      <ul className="reading-guides" aria-label="Selected guides">
        {guides.map(lesson => (
          <li key={lesson.id}>
            <a href={lessonUrl(lesson)}>
              <div className={"lab-tile " + lesson.art}><Print art={lesson.art} /></div>
              <div>
                <div className="reading-meta">{lesson.topic} <span>{minutes(lesson)} min read</span></div>
                <h3>{lesson.title}</h3>
              </div>
              <ReadingArrow />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
