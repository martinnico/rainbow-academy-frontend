"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { activities, lessons } from "@/lib/api";
import type {
  ActivityRequestDTO,
  ActivityQuizQuestionRequestDTO,
  ActivityResponseDTO,
  LessonResponseDTO,
} from "@/types/api";

const inputClass = "mt-2 h-11 w-full rounded-xl border border-stone-200 bg-[#fffdfa] px-3 text-sm text-stone-700 outline-none focus:border-[#7aaee8] focus:ring-4 focus:ring-[#7aaee8]/10";
const newQuestion = (orderIndex: number): ActivityQuizQuestionRequestDTO => ({
  questionText: "",
  orderIndex,
  options: [{ optionText: "", isCorrect: true }],
});

interface ActivityEditorProps {
  lesson: LessonResponseDTO;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
  onRequestDelete: (target: { type: "ACTIVITY"; id: number; name: string }) => void;
}

export default function ActivityEditor({
  lesson,
  onError,
  onNotice,
  onRequestDelete,
}: ActivityEditorProps) {
  const [activityId, setActivityId] = useState<number | null>(lesson.activity?.id ?? null);
  const [type, setType] = useState<"WORD_SEARCH" | "QUIZ">(lesson.activity?.type ?? "WORD_SEARCH");
  const [title, setTitle] = useState(lesson.activity?.title ?? "");
  const [instructions, setInstructions] = useState(lesson.activity?.instructions ?? "");
  const [minPassScore, setMinPassScore] = useState(lesson.activity?.minPassScore ?? 60);
  const [words, setWords] = useState((lesson.activity?.words ?? []).join(", "));
  const [questions, setQuestions] = useState<ActivityQuizQuestionRequestDTO[]>(
    toQuestionDrafts(lesson.activity),
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const loadActivity = async () => {
      setLoading(true);
      try {
        const current = lesson.activity ?? await lessons.getLessonActivity(lesson.id);
        if (!active) return;
        setActivityId(current.id);
        setType(current.type);
        setTitle(current.title);
        setInstructions(current.instructions ?? "");
        setMinPassScore(current.minPassScore);
        setWords(current.words.join(", "));
        setQuestions(toQuestionDrafts(current));
      } catch {
        if (!active) return;
        setActivityId(null);
        setTitle("");
        setInstructions("");
        setMinPassScore(60);
        setWords("");
        setQuestions([]);
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadActivity();
    return () => { active = false; };
  }, [lesson]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload: ActivityRequestDTO = {
      lessonId: lesson.id,
      type,
      title: title.trim(),
      instructions: instructions.trim(),
      minPassScore,
      words: type === "WORD_SEARCH" ? words.split(",").map((word) => word.trim()).filter(Boolean) : [],
      questions: type === "QUIZ" ? questions.map((question, index) => ({ ...question, orderIndex: index + 1 })) : [],
    };
    if (type === "QUIZ" && questions.some((question) => !question.options.some((option) => option.isCorrect))) {
      onError("Cada pregunta debe tener una opción correcta marcada.");
      return;
    }
    try {
      const saved = activityId === null
        ? await activities.createActivity(payload)
        : await activities.updateActivity(activityId, payload);
      setActivityId(saved.id);
      onNotice(activityId === null ? "Actividad creada correctamente." : "Actividad actualizada correctamente.");
    } catch (saveError) {
      onError(saveError instanceof Error ? saveError.message : "No pudimos guardar la actividad.");
    }
  };

  const updateQuestion = (index: number, update: ActivityQuizQuestionRequestDTO) =>
    setQuestions((current) => current.map((question, questionIndex) => questionIndex === index ? update : question));

  return (
    <form onSubmit={save} className="rounded-3xl border border-purple-100 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-purple-500">Actividad interactiva</p><h3 className="mt-2 text-2xl font-semibold text-stone-800">{activityId === null ? "Crear actividad" : "Editar actividad"}</h3></div>
        {activityId !== null && <button type="button" onClick={() => onRequestDelete({ type: "ACTIVITY", id: activityId, name: title || "Actividad" })} className="rounded-xl bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-700">🗑️ Eliminar Actividad</button>}
      </div>
      {loading && <p className="mt-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-700">Cargando actividad...</p>}
      <div className="mt-5 grid gap-4">
        <label className="text-xs font-semibold text-stone-600">Tipo<select value={type} onChange={(event) => setType(event.target.value as "WORD_SEARCH" | "QUIZ")} className={inputClass}><option value="WORD_SEARCH">WORD_SEARCH · Sopa de Letras</option><option value="QUIZ">QUIZ · Cuestionario</option></select></label>
        <label className="text-xs font-semibold text-stone-600">Título<input required value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} /></label>
        <label className="text-xs font-semibold text-stone-600">Puntaje mínimo<input required min={0} max={100} type="number" value={minPassScore} onChange={(event) => setMinPassScore(Number(event.target.value))} className={inputClass} /></label>
        {type === "WORD_SEARCH" ? (
          <label className="text-xs font-semibold text-stone-600">Palabras separadas por coma<textarea required value={words} onChange={(event) => setWords(event.target.value)} className={`${inputClass} h-24 py-3`} placeholder="rainbow, book, star" /><span className="mt-1 block font-normal text-stone-400">La matriz se genera automáticamente.</span></label>
        ) : (
          <div className="space-y-4">
            {questions.map((question, questionIndex) => (
              <fieldset key={questionIndex} className="rounded-2xl border border-purple-100 bg-purple-50/40 p-4">
                <div className="flex items-center justify-between"><legend className="text-sm font-semibold text-stone-700">Pregunta {questionIndex + 1}</legend><button type="button" disabled={questions.length === 1} onClick={() => setQuestions((current) => current.filter((_, index) => index !== questionIndex))} className="text-rose-500 disabled:opacity-40"><Trash2 className="size-4" /></button></div>
                <textarea required value={question.questionText} onChange={(event) => updateQuestion(questionIndex, { ...question, questionText: event.target.value })} className={`${inputClass} h-20 py-3`} placeholder="Escribí la pregunta" />
                <div className="mt-3 space-y-2">{question.options.map((option, optionIndex) => <div key={optionIndex} className="flex items-center gap-2"><input required value={option.optionText} onChange={(event) => updateQuestion(questionIndex, { ...question, options: question.options.map((item, index) => index === optionIndex ? { ...item, optionText: event.target.value } : item) })} className={`${inputClass} mt-0`} placeholder={`Opción ${optionIndex + 1}`} /><label className="flex shrink-0 items-center gap-1 text-xs text-stone-500"><input type="radio" name={`correct-${questionIndex}`} checked={option.isCorrect} onChange={() => updateQuestion(questionIndex, { ...question, options: question.options.map((item, index) => ({ ...item, isCorrect: index === optionIndex })) })} /> Correcta</label><button type="button" disabled={question.options.length === 1} onClick={() => updateQuestion(questionIndex, { ...question, options: question.options.filter((_, index) => index !== optionIndex) })} className="text-rose-400 disabled:opacity-40"><Trash2 className="size-4" /></button></div>)}</div>
                <button type="button" onClick={() => updateQuestion(questionIndex, { ...question, options: [...question.options, { optionText: "", isCorrect: false }] })} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-purple-700"><Plus className="size-3.5" />Agregar opción</button>
              </fieldset>
            ))}
            <button type="button" onClick={() => setQuestions((current) => [...current, newQuestion(current.length + 1)])} className="inline-flex items-center gap-1 text-sm font-semibold text-purple-700"><Plus className="size-4" />Agregar pregunta</button>
          </div>
        )}
        <button type="submit" className="rounded-xl bg-stone-800 px-4 py-3 text-sm font-semibold text-white">💾 Guardar actividad</button>
      </div>
    </form>
  );
}

function toQuestionDrafts(activity?: ActivityResponseDTO | null): ActivityQuizQuestionRequestDTO[] {
  return activity?.questions.map((question) => ({
    questionText: question.questionText,
    orderIndex: question.orderIndex,
    options: question.options.map((option) => ({ optionText: option.optionText, isCorrect: option.isCorrect })),
  })) ?? [];
}
