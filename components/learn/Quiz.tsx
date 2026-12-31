"use client";
import {useState} from "react";
import type { Lesson } from "@/lib/learn";
export function Quiz({quiz}:{quiz: Lesson["quiz"]}){
  const [pick,choose]=useState<number>();
  return <aside className="lab-quiz"><div className="lab-label">Quick check</div><h3 id="check-question">{quiz.question}</h3>
    <div className="lab-choices" role="group" aria-labelledby="check-question">{quiz.choices.map((answer,i)=><button type="button" aria-pressed={pick===i} key={answer} onClick={()=>choose(i)}>{answer}</button>)}</div>
    <div role="status">{pick!==undefined&&<p><b>{pick===quiz.correct?"Correct.":`Answer: ${quiz.choices[quiz.correct]}.`}</b> {quiz.reason}</p>}</div>
  </aside>
}
