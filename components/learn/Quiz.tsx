"use client";
import {useState} from "react";
import type { Lesson } from "@/lib/learn";
export function Quiz({quiz}:{quiz: Lesson["quiz"]}){
  const [pick,choose]=useState<number>();
  return <aside className="lab-quiz"><div className="lab-label">Quick check</div><h3>{quiz.question}</h3>
    <div>{quiz.choices.map((answer,i)=><button type="button" aria-pressed={pick===i} key={answer} onClick={()=>choose(i)}>{answer}</button>)}</div>
    <div role="status">{pick!==undefined&&<p><b>{pick===quiz.correct?"Correct.":"Look again."}</b> {quiz.reason}</p>}</div>
  </aside>
}
