export const metadata = { title: "Aviso de privacidad" }

/**
 * Aviso de privacidad simplificado (LFPDPPP). El texto final lo revisa el abogado del dueño de cada instancia;
 * aquí queda la estructura obligatoria.
 */
export default function PrivacyPage() {
  return (
    <article className="prose prose-sm mx-auto max-w-2xl space-y-4 text-sm leading-relaxed dark:prose-invert">
      <h1 className="font-display text-4xl font-black">Aviso de privacidad</h1>
      <p>El responsable del tratamiento de tus datos personales es el organizador de esta liga, identificado en el pie de página.</p>
      <h2 className="font-display text-2xl font-extrabold">Datos que recabamos</h2>
      <p>Nombre, correo, teléfono, fecha de nacimiento, fotografía y, si la liga lo pide, una identificación. Además, tu participación deportiva: equipos, partidos, goles, tarjetas y sanciones.</p>
      <h2 className="font-display text-2xl font-extrabold">Para qué los usamos</h2>
      <p>Para inscribirte y validar tu identidad en los partidos (credencial y pase de lista), avisarte de horarios, resultados y sanciones, y publicar estadísticas de la liga. Tu fecha de nacimiento y tu identificación no son públicas.</p>
      <h2 className="font-display text-2xl font-extrabold">Con quién los compartimos</h2>
      <p>Con nadie fuera de la liga, salvo obligación legal. Tu nombre, foto y estadísticas son visibles para quien consulte la liga.</p>
      <h2 className="font-display text-2xl font-extrabold">Tus derechos (ARCO)</h2>
      <p>Puedes acceder, rectificar, cancelar u oponerte al uso de tus datos escribiendo al correo de contacto de la liga. Responderemos en un máximo de 20 días hábiles.</p>
      <h2 className="font-display text-2xl font-extrabold">Menores de edad</h2>
      <p>En ligas infantiles o juveniles, la cuenta la crea y administra el padre, madre o tutor.</p>
    </article>
  )
}
