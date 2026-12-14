import guides from "@/content/learn.json";
import study from "@/content/checkout-2026-12.json";

export const lessons = guides;
export type Lesson = typeof guides[number];
const headline = ["AI shopping is growing.", "Who checked out?"];
export const research = {
  path: "/research/who-checked-out",
  date: "2026-12-14",
  headline,
  title: headline.join(" "),
  summary: "We reviewed seven company announcements to see when an AI assistant actually placed an order or initiated a payment.",
  records: study,
};
export const evidence = [
  { id: "action", name: "Agent payments", color: "#087655", note: "The company describes an agent carrying out a payment or purchase, including controlled pilots." },
  { id: "reach", name: "Traffic or orders", color: "#6459ab", note: "An AI channel led a shopper to a store. The report leaves the final checkout step open." },
  { id: "usage", name: "Product usage", color: "#a55728", note: "The provider counts transactions in an AI payment product. The level of human involvement varies." },
  { id: "ready", name: "Readiness", color: "#486991", note: "Organizations joined a program. The enrollment figure says nothing about their payment volume." },
].map(group=>({...group,count:study.filter(r=>r.group===group.id).length}));
export const quote = "Of seven company announcements reviewed by AgentEconomy, three described agents carrying out payments or purchases, including controlled pilots.";
export const updated = [research.date,...guides.map(g=>g.reviewed)].sort().at(-1)!;
export function minutes(g: Lesson) {
  const words=[g.answer,...g.sections.flat(),g.quiz.question,g.quiz.reason].join(' ').split(/\s+/).length;
  return Math.max(1,Math.ceil(words/180));
}
export function stamp(date:string) {
  return new Date(date).toLocaleDateString("en-US",{timeZone:"UTC",day:"numeric",month:"short",year:"numeric"});
}
export function lessonUrl(g:Lesson) { return "/learn/"+g.id; }
