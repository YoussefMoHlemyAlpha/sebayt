import { redirect } from 'next/navigation';

// The course page (/courses/[id]) now serves the learning experience inline for
// enrolled students — no separate player step. Keep this route as a redirect so
// existing links and bookmarks (and the localStorage resume key) keep working.
export default async function CourseLearnRedirect({ params }) {
  const { courseId } = await params;
  redirect(`/courses/${courseId}`);
}
