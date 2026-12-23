"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, BookOpen, ClipboardList, Plus, Users } from "lucide-react";
import ActivityEditor from "@/components/admin/ActivityEditor";
import { activities, courses, ebooks, lessons, students, verifyPassword } from "@/lib/api";
import type { CourseRequestDTO, CourseResponseDTO, EbookRequestDTO, EbookResponseDTO, LessonRequestDTO, LessonResponseDTO, UserProfileResponseDTO } from "@/types/api";

const inputClass = "mt-2 h-11 w-full rounded-xl border border-stone-200 bg-[#fffdfa] px-3 text-sm text-stone-700 outline-none focus:border-[#7aaee8] focus:ring-4 focus:ring-[#7aaee8]/10";
const emptyCourse: CourseRequestDTO = { title: "", description: "", level: "BEGINNER", monthlyPrice: 0, active: true };
const emptyLesson: LessonRequestDTO = { courseId: 0, orderIndex: 1, title: "", videoUrl: "", description: "" };
const emptyEbook: EbookRequestDTO = { title: "", description: "", price: 0, filePath: "", coverUrl: "" };
type Section = "courses" | "students" | "ebooks";
type ViewStep = "COURSES" | "LESSONS" | "LESSON_EDITOR";
type DeleteTarget = { type: "COURSE" | "LESSON" | "ACTIVITY" | "EBOOK"; id: number; name: string };

export default function AdminPage() {
  const [section, setSection] = useState<Section>("courses");
  const [courseList, setCourseList] = useState<CourseResponseDTO[]>([]);
  const [ebookList, setEbookList] = useState<EbookResponseDTO[]>([]);
  const [studentList, setStudentList] = useState<UserProfileResponseDTO[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextCourses, nextEbooks, nextStudents] = await Promise.all([courses.getCourses(), ebooks.getEbooks(), students.getStudents()]);
      setCourseList(nextCourses);
      setEbookList(nextEbooks);
      setStudentList(nextStudents);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No pudimos cargar el panel.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    const timeoutId = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timeoutId);
  }, []);

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 3500);
  };
  const confirmDelete = async (password: string) => {
    if (!deleteTarget) return;
    try {
      await verifyPassword(password);
      if (deleteTarget.type === "COURSE") await courses.deleteCourse(deleteTarget.id);
      if (deleteTarget.type === "LESSON") await lessons.deleteLesson(deleteTarget.id);
      if (deleteTarget.type === "ACTIVITY") await activities.deleteActivity(deleteTarget.id);
      if (deleteTarget.type === "EBOOK") await ebooks.deleteEbook(deleteTarget.id);
      setDeleteTarget(null);
      setReloadKey((current) => current + 1);
      await load();
      showNotice("Eliminado correctamente.");
    } catch (deleteError) {
      throw deleteError instanceof Error ? deleteError : new Error("Contraseña incorrecta");
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-rose-50/70 via-purple-50/50 to-sky-50/70 pb-16">
      <header className="border-b border-purple-100/80 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-10 md:px-12">
          <div><p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#7aaee8]">Panel de administración</p><h1 className="mt-2 text-4xl text-stone-900" style={{ fontFamily: "var(--font-playfair)" }}>Rainbow Academy</h1></div>
          <button type="button" onClick={() => void load()} className="rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-semibold text-stone-600">Actualizar</button>
          <nav className="flex w-full flex-wrap gap-2">{([["courses", "Cursos y contenido", BookOpen], ["students", "Alumnos", Users], ["ebooks", "Ebooks", ClipboardList]] as const).map(([key, label, Icon]) => <button key={key} type="button" onClick={() => setSection(key)} className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold ${section === key ? "bg-gradient-to-r from-pink-100 via-purple-100 to-sky-100 text-[#8062c4]" : "border border-purple-100 bg-white text-stone-500"}`}><Icon className="size-4" />{label}</button>)}</nav>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-6 pt-8 md:px-12">
        {loading && <Notice tone="info">Cargando datos del backend...</Notice>}
        {error && <Notice tone="error">{error}<button type="button" onClick={() => void load()} className="ml-3 underline">Reintentar</button></Notice>}
        {notice && <Notice tone="success">{notice}</Notice>}
        {!loading && !error && section === "courses" && <CourseContent key={reloadKey} courses={courseList} onCoursesChange={setCourseList} onNotice={showNotice} onError={setError} onRequestDelete={setDeleteTarget} />}
        {!loading && !error && section === "students" && <StudentsPanel data={studentList} onChange={setStudentList} onNotice={showNotice} onError={setError} />}
        {!loading && !error && section === "ebooks" && <EbooksPanel data={ebookList} onChange={setEbookList} onNotice={showNotice} onError={setError} onRequestDelete={setDeleteTarget} />}
      </div>
      {deleteTarget && <DeleteModal target={deleteTarget} onCancel={() => setDeleteTarget(null)} onConfirm={confirmDelete} />}
    </main>
  );
}

function CourseContent({ courses: courseList, onCoursesChange, onNotice, onError, onRequestDelete }: { courses: CourseResponseDTO[]; onCoursesChange: (items: CourseResponseDTO[]) => void; onNotice: (message: string) => void; onError: (message: string) => void; onRequestDelete: (target: DeleteTarget) => void }) {
  const [viewStep, setViewStep] = useState<ViewStep>("COURSES");
  const [selectedCourse, setSelectedCourse] = useState<CourseResponseDTO | null>(null);
  const [selectedLesson, setSelectedLesson] = useState<LessonResponseDTO | null>(null);
  const [lessonList, setLessonList] = useState<LessonResponseDTO[]>([]);
  const [courseForm, setCourseForm] = useState<CourseRequestDTO>(emptyCourse);
  const [lessonForm, setLessonForm] = useState<LessonRequestDTO>(emptyLesson);
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [showLessonForm, setShowLessonForm] = useState(false);

  const openCourse = async (course: CourseResponseDTO) => {
    try {
      setSelectedCourse(course);
      setLessonList((await lessons.getLessonsByCourse(course.id)).sort((a, b) => a.orderIndex - b.orderIndex));
      setViewStep("LESSONS");
    } catch (loadError) { onError(loadError instanceof Error ? loadError.message : "No pudimos cargar las lecciones."); }
  };
  const saveCourse = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const saved = await courses.createCourse(courseForm);
      onCoursesChange([...courseList, saved]);
      setCourseForm(emptyCourse);
      setShowCourseForm(false);
      onNotice("Curso creado correctamente.");
    } catch (saveError) { onError(saveError instanceof Error ? saveError.message : "No pudimos guardar el curso."); }
  };
  const updateCourse = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedCourse) return;
    try {
      const saved = await courses.updateCourse(selectedCourse.id, selectedCourse);
      setSelectedCourse(saved);
      onCoursesChange(courseList.map((course) => course.id === saved.id ? saved : course));
      onNotice("Cambios del curso guardados.");
    } catch (saveError) { onError(saveError instanceof Error ? saveError.message : "No pudimos actualizar el curso."); }
  };
  const saveLesson = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const saved = await lessons.createLesson(lessonForm);
      setLessonList((current) => [...current, saved].sort((a, b) => a.orderIndex - b.orderIndex));
      setLessonForm({ ...emptyLesson, courseId: selectedCourse?.id ?? 0 });
      setShowLessonForm(false);
      onNotice("Lección creada correctamente.");
    } catch (saveError) { onError(saveError instanceof Error ? saveError.message : "No pudimos guardar la lección."); }
  };
  const updateLesson = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedLesson) return;
    try {
      const saved = await lessons.updateLesson(selectedLesson.id, { ...selectedLesson, courseId: selectedCourse?.id ?? selectedLesson.courseId });
      setSelectedLesson(saved);
      setLessonList((current) => current.map((lesson) => lesson.id === saved.id ? saved : lesson));
      onNotice("Video y descripción guardados.");
    } catch (saveError) { onError(saveError instanceof Error ? saveError.message : "No pudimos actualizar la lección."); }
  };

  if (viewStep === "LESSON_EDITOR" && selectedCourse && selectedLesson) {
    return <section className="space-y-5"><button type="button" onClick={() => setViewStep("LESSONS")} className="inline-flex items-center gap-2 text-sm font-semibold text-[#527db3]"><ArrowLeft className="size-4" />Volver a las Lecciones de {selectedCourse.title}</button><h2 className="text-3xl font-semibold text-stone-800">Lección #{selectedLesson.orderIndex}: {selectedLesson.title}</h2><FormCard title="Video y Descripción de la Lección" onSubmit={updateLesson}><Field label="Título" value={selectedLesson.title} onChange={(value) => setSelectedLesson({ ...selectedLesson, title: value })} /><Field label="Orden" type="number" value={selectedLesson.orderIndex} onChange={(value) => setSelectedLesson({ ...selectedLesson, orderIndex: Number(value) })} /><Field label="URL del video" value={selectedLesson.videoUrl} onChange={(value) => setSelectedLesson({ ...selectedLesson, videoUrl: value })} /><Field label="Descripción" value={selectedLesson.description} onChange={(value) => setSelectedLesson({ ...selectedLesson, description: value })} textarea />{selectedLesson.videoUrl && <div className="rounded-2xl bg-stone-100 p-3"><iframe title="Vista previa del video" src={toEmbedUrl(selectedLesson.videoUrl) ?? selectedLesson.videoUrl} className="aspect-video w-full rounded-xl" /><button type="button" onClick={() => setSelectedLesson({ ...selectedLesson, videoUrl: "" })} className="mt-3 rounded-xl bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-700">Quitar video</button></div>}<button className="rounded-xl bg-stone-800 px-4 py-3 text-sm font-semibold text-white">💾 Guardar cambios de Video y Descripción</button></FormCard><ActivityEditor lesson={selectedLesson} onError={onError} onNotice={onNotice} onRequestDelete={onRequestDelete} /></section>;
  }
  if (viewStep === "LESSONS" && selectedCourse) {
    return <section className="space-y-6"><button type="button" onClick={() => setViewStep("COURSES")} className="inline-flex items-center gap-2 text-sm font-semibold text-[#527db3]"><ArrowLeft className="size-4" />Volver a la Lista de Cursos</button><FormCard title="Cabecera Editable del Curso" onSubmit={updateCourse}><Field label="Título" value={selectedCourse.title} onChange={(value) => setSelectedCourse({ ...selectedCourse, title: value })} /><Field label="Descripción" value={selectedCourse.description} onChange={(value) => setSelectedCourse({ ...selectedCourse, description: value })} textarea /><label className="text-xs font-semibold text-stone-600">Nivel<select value={selectedCourse.level} onChange={(event) => setSelectedCourse({ ...selectedCourse, level: event.target.value as CourseRequestDTO["level"] })} className={inputClass}><option value="BEGINNER">BEGINNER</option><option value="INTERMEDIATE">INTERMEDIATE</option><option value="ADVANCED">ADVANCED</option></select></label><Field label="Precio mensual" type="number" value={selectedCourse.monthlyPrice} onChange={(value) => setSelectedCourse({ ...selectedCourse, monthlyPrice: Number(value) })} /><button className="rounded-xl bg-stone-800 px-4 py-3 text-sm font-semibold text-white">💾 Guardar cambios del curso</button></FormCard><div className="flex items-center justify-between"><h2 className="text-2xl font-semibold text-stone-800">Lecciones de {selectedCourse.title}</h2><button type="button" onClick={() => { setLessonForm({ ...emptyLesson, courseId: selectedCourse.id }); setShowLessonForm(true); }} className="rounded-full bg-stone-800 px-4 py-2 text-sm font-semibold text-white">+ Crear Nueva Lección en este Curso</button></div>{showLessonForm && <FormCard title="Nueva Lección" onSubmit={saveLesson}><Field label="Orden" type="number" value={lessonForm.orderIndex} onChange={(value) => setLessonForm({ ...lessonForm, orderIndex: Number(value) })} /><Field label="Título" value={lessonForm.title} onChange={(value) => setLessonForm({ ...lessonForm, title: value })} /><Field label="URL del video" value={lessonForm.videoUrl} onChange={(value) => setLessonForm({ ...lessonForm, videoUrl: value })} /><Field label="Descripción" value={lessonForm.description} onChange={(value) => setLessonForm({ ...lessonForm, description: value })} textarea /><button className="rounded-xl bg-stone-800 px-4 py-2 text-sm font-semibold text-white">Guardar lección</button></FormCard>}<div className="grid gap-4 md:grid-cols-2">{lessonList.map((lesson) => <article key={lesson.id} className="rounded-3xl border border-purple-100 bg-white p-5 shadow-sm"><p className="text-xs font-bold uppercase tracking-widest text-[#7aaee8]">Lección {lesson.orderIndex}</p><h3 className="mt-2 text-lg font-semibold text-stone-800">{lesson.title}</h3><span className="mt-3 inline-flex rounded-full bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-700">{lesson.activity ? `${lesson.activity.type === "QUIZ" ? "❓ Quiz" : "🧩 Sopa de Letras"}: ${lesson.activity.title}` : "Sin actividad"}</span><div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => { setSelectedLesson(lesson); setViewStep("LESSON_EDITOR"); }} className="rounded-xl bg-sky-100 px-3 py-2 text-xs font-semibold text-sky-700">✏️ Editar Lección (Video, Descripción y Actividad)</button><button type="button" onClick={() => onRequestDelete({ type: "LESSON", id: lesson.id, name: lesson.title })} className="rounded-xl bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-700">🗑️ Eliminar Lección</button></div></article>)}</div></section>;
  }
  return <section className="space-y-6"><div className="flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#7aaee8]">Pantalla 1 · Cursos</p><h2 className="mt-2 text-3xl font-semibold text-stone-800">Cursos y contenido</h2></div><button type="button" onClick={() => setShowCourseForm((current) => !current)} className="rounded-full bg-stone-800 px-4 py-2 text-sm font-semibold text-white"><Plus className="mr-1 inline size-4" />Crear Nuevo Curso</button></div>{showCourseForm && <FormCard title="Nuevo Curso" onSubmit={saveCourse}><Field label="Título" value={courseForm.title} onChange={(value) => setCourseForm({ ...courseForm, title: value })} /><Field label="Descripción" value={courseForm.description} onChange={(value) => setCourseForm({ ...courseForm, description: value })} textarea /><label className="text-xs font-semibold text-stone-600">Nivel<select value={courseForm.level} onChange={(event) => setCourseForm({ ...courseForm, level: event.target.value as CourseRequestDTO["level"] })} className={inputClass}><option value="BEGINNER">BEGINNER</option><option value="INTERMEDIATE">INTERMEDIATE</option><option value="ADVANCED">ADVANCED</option></select></label><Field label="Precio mensual" type="number" value={courseForm.monthlyPrice} onChange={(value) => setCourseForm({ ...courseForm, monthlyPrice: Number(value) })} /><button className="rounded-xl bg-stone-800 px-4 py-2 text-sm font-semibold text-white">Guardar curso</button></FormCard>}<div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{courseList.map((course) => <article key={course.id} className="rounded-3xl border border-purple-100 bg-white p-5 shadow-sm"><h3 className="text-xl font-semibold text-stone-800">{course.title}</h3><p className="mt-2 text-xs font-bold uppercase tracking-widest text-[#7aaee8]">{course.level}</p><p className="mt-3 text-sm text-stone-500">{course.description}</p><p className="mt-3 font-semibold text-stone-800">${course.monthlyPrice.toLocaleString("es-AR")}</p><div className="mt-5 grid gap-2"><button type="button" onClick={() => void openCourse(course)} className="rounded-xl bg-sky-100 px-3 py-2 text-sm font-semibold text-sky-700">✏️ Editar Curso y ver Lecciones</button><button type="button" onClick={() => onRequestDelete({ type: "COURSE", id: course.id, name: course.title })} className="rounded-xl bg-rose-100 px-3 py-2 text-sm font-semibold text-rose-700">🗑️ Eliminar Curso</button></div></article>)}</div></section>;
}

function DeleteModal({ target, onCancel, onConfirm }: { target: DeleteTarget; onCancel: () => void; onConfirm: (password: string) => Promise<void> }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setBusy(true); setError(null); try { await onConfirm(password); } catch (confirmError) { setError(confirmError instanceof Error ? "Contraseña incorrecta" : "No pudimos validar la contraseña."); } finally { setBusy(false); } };
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/30 p-4"><form onSubmit={submit} className="w-full max-w-md rounded-3xl border border-pink-100 bg-white p-6 shadow-2xl"><h2 className="text-xl font-semibold text-stone-800">Confirmar eliminación</h2><p className="mt-3 text-sm text-stone-600">¿Estás segura de que querés eliminar {target.name}? Esta acción no se puede deshacer.</p><label className="mt-5 block text-sm font-semibold text-stone-700">Contraseña actual<input required type="password" value={password} onChange={(event) => setPassword(event.target.value)} className={inputClass} /></label>{error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" onClick={onCancel} className="rounded-xl px-4 py-2 text-sm text-stone-500">Cancelar</button><button disabled={busy} className="rounded-xl bg-rose-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Validando..." : "Confirmar y Eliminar"}</button></div></form></div>;
}

function EbooksPanel({ data, onChange, onNotice, onError, onRequestDelete }: { data: EbookResponseDTO[]; onChange: (items: EbookResponseDTO[]) => void; onNotice: (message: string) => void; onError: (message: string) => void; onRequestDelete: (target: DeleteTarget) => void }) {
  const [form, setForm] = useState<EbookRequestDTO>(emptyEbook);
  const save = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); try { const saved = await ebooks.createEbook(form); onChange([...data, saved]); setForm(emptyEbook); onNotice("Ebook creado correctamente."); } catch (saveError) { onError(saveError instanceof Error ? saveError.message : "No pudimos guardar el ebook."); } };
  return <section className="space-y-5"><FormCard title="Nuevo ebook" onSubmit={save}><Field label="Título" value={form.title} onChange={(value) => setForm({ ...form, title: value })} /><Field label="Descripción" value={form.description} onChange={(value) => setForm({ ...form, description: value })} textarea /><Field label="Precio" type="number" value={form.price} onChange={(value) => setForm({ ...form, price: Number(value) })} /><Field label="Ruta del archivo" value={form.filePath} onChange={(value) => setForm({ ...form, filePath: value })} /><button className="rounded-xl bg-stone-800 px-4 py-2 text-sm font-semibold text-white">Guardar ebook</button></FormCard><div className="grid gap-4 md:grid-cols-2">{data.map((ebook) => <article key={ebook.id} className="rounded-3xl border border-purple-100 bg-white p-5"><h3 className="font-semibold text-stone-800">{ebook.title}</h3><p className="mt-2 text-sm text-stone-500">{ebook.description}</p><button type="button" onClick={() => onRequestDelete({ type: "EBOOK", id: ebook.id, name: ebook.title })} className="mt-4 rounded-xl bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-700">🗑️ Eliminar Ebook</button></article>)}</div></section>;
}

function StudentsPanel({ data }: { data: UserProfileResponseDTO[]; onChange: (items: UserProfileResponseDTO[]) => void; onNotice: (message: string) => void; onError: (message: string) => void }) { return <section className="rounded-3xl border border-purple-100 bg-white p-6 shadow-sm"><h2 className="text-2xl font-semibold text-stone-800">Alumnos</h2><div className="mt-5 grid gap-3">{data.map((student) => <article key={student.id} className="rounded-2xl bg-[#fffdfa] p-4"><p className="font-semibold text-stone-800">{student.fullName}</p><p className="text-sm text-stone-500">{student.email ?? student.username}</p></article>)}</div></section>; }
function FormCard({ title, onSubmit, children }: { title: string; onSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>; children: ReactNode }) { return <form onSubmit={onSubmit} className="rounded-3xl border border-purple-100 bg-white p-6 shadow-sm"><h3 className="text-xl font-semibold text-stone-800">{title}</h3><div className="mt-4 grid gap-4">{children}</div></form>; }
function Field({ label, value, onChange, type = "text", textarea = false }: { label: string; value: string | number; onChange: (value: string) => void; type?: string; textarea?: boolean }) { return <label className="text-xs font-semibold text-stone-600">{label}{textarea ? <textarea required value={value} onChange={(event) => onChange(event.target.value)} className={`${inputClass} h-24 py-3`} /> : <input required type={type} value={value} onChange={(event) => onChange(event.target.value)} className={inputClass} />}</label>; }
function Notice({ tone, children }: { tone: "info" | "error" | "success"; children: ReactNode }) { const styles = { info: "bg-[#f5f8fc] text-[#527db3]", error: "bg-[#fff0ed] text-[#a34d45]", success: "bg-[#eaf5e5] text-[#3b6d11]" }; return <div className={`mb-4 rounded-2xl border border-white p-4 text-sm ${styles[tone]}`}>{children}</div>; }
function toEmbedUrl(value: string): string | null { try { const url = new URL(value); if (url.hostname === "youtu.be") return `https://www.youtube.com/embed/${url.pathname.slice(1)}`; if (url.hostname.includes("youtube.com")) { const videoId = url.searchParams.get("v"); return videoId ? `https://www.youtube.com/embed/${videoId}` : value; } return value; } catch { return null; } }
