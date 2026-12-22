import guides from "@/content/learn.json";
import study from "@/content/checkout-2026-12.json";

export const lessons = guides;
export type Lesson = typeof guides[number];
const headline = ["AI can shape what we buy", "without placing the order"];
export const research = {
  path: "/research/who-checked-out",
  date: "2026-12-14",
  revised: "2026-12-21",
  headline,
  title: headline.join(" "),
  summary: "Shoppers report switching brands after AI recommendations. Three U.S. surveys and seven company disclosures show what checkout data misses.",
  records: study,
};
export const evidence = [
  { id: "action", name: "Agent workflows", color: "#087655", note: "An agent can submit an order or payment in these examples. Two releases confirm completion. One describes a pilot launch." },
  { id: "reach", name: "Traffic or orders", color: "#6459ab", note: "An AI channel led a shopper to a store. The report leaves the final checkout step open." },
  { id: "usage", name: "Product usage", color: "#a55728", note: "The provider counts transactions in an AI payment product. The level of human involvement varies." },
  { id: "ready", name: "Readiness", color: "#486991", note: "Organizations joined a program. The enrollment figure says nothing about their payment volume." },
].map(group=>({...group,count:study.filter(r=>r.group===group.id).length}));
export const quote = "AI can influence which brand a shopper chooses even when the shopper places the order. In Envision Horizons’ 2026 U.S. survey, nearly 79% of AI shoppers reported switching brands following an AI recommendation.";
export const updated = [research.date,...guides.map(g=>g.reviewed)].sort().at(-1)!;
export function minutes(g: Lesson) {
  const words=[g.answer,...g.sections.flat(),g.quiz.question,g.quiz.reason].join(' ').split(/\s+/).length;
  return Math.max(1,Math.ceil(words/180));
}
export function stamp(date:string) {
  return new Date(date).toLocaleDateString("en-US",{timeZone:"UTC",day:"numeric",month:"short",year:"numeric"});
}
export function lessonUrl(g:Lesson) { return "/learn/"+g.id; }
