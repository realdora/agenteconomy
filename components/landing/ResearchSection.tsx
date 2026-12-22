import { research, stamp } from "@/lib/learn";
import { study } from "@/lib/ucp-study";
import { ReadingArrow, ReadingHeader } from "./ReadingHeader";
import { CheckoutCover, WebCover } from "./StudyCovers";

// Feature two findings from the published editions. The homepage never mixes
// current Dashboard readings into an older study.
const featured = [
  {
    path: study.path,
    date: study.published,
    topic: "AI shopping · UCP",
    question: <>{study.headline[0]} <em>{study.headline[1]}</em></>,
    finding: study.finding,
    Cover: WebCover,
  },
  {
    path: research.path,
    date: research.date,
    topic: "Agentic commerce",
    question: <>How AI shapes <em>what we buy</em></>,
    finding: "In one U.S. survey, nearly 79% of shoppers who used AI said they had switched brands on its recommendation.",
    Cover: CheckoutCover,
  },
];

export function ResearchSection() {
  return (
    <section id="research" className="reading wrap" aria-labelledby="research-title">
      <ReadingHeader title="Research" link="All research" href="/research" id="research-title" />
      <div className="study-spread">
        {featured.map(({ path, date, topic, question, finding, Cover }) => (
          <a className="study-link" key={path} href={path}>
            <div className="study-cover"><Cover /></div>
            <div className="reading-meta">{topic}<time dateTime={date}>{stamp(date)}</time></div>
            <h3><span>{question}</span><ReadingArrow diagonal /></h3>
            <p>{finding}</p>
          </a>
        ))}
      </div>
    </section>
  );
}
