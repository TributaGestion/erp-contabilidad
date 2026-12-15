// Fases 3-7 todavía no están construidas en React — a propósito, una por
// una, con confirmación entre medio (así lo pediste). Mientras tanto, la
// función sigue 100% disponible en la app clásica (public/index.html), para
// no perder operatividad durante la migración.
export default function ModulePlaceholder({ nombre }) {
  return (
    <div className="glass rounded-xl p-10 text-center">
      <h2 className="font-display text-xl font-bold text-white mb-2">{nombre}</h2>
      <p className="text-white/40 text-sm max-w-md mx-auto">
        El dashboard ejecutivo y los submódulos de "{nombre}" llegan en la próxima fase.
        Mientras tanto, esta sección sigue 100% operativa en la app clásica del ERP
        (la que ya conoces, en el puerto 3000 directo, sin pasar por este frontend nuevo).
      </p>
    </div>
  );
}
