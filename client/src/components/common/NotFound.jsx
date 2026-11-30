export default function NotFound({ onBackHome }) {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 pt-28 text-center bg-[#FAF9F6] text-neutral-950">
      <div className="w-20 h-20 bg-[#FF5500]/10 text-[#FF5500] rounded-3xl flex items-center justify-center mb-6 border border-[#FF5500]/20 text-3xl font-extrabold tracking-wider">
        404
      </div>
      <h1 className="text-3xl font-bold mb-3 tracking-tight text-neutral-950">Page Not Found</h1>
      <p className="text-neutral-600 max-w-md mb-8 text-sm leading-relaxed">
        The destination you are looking for does not exist or has been moved. You can easily find available verified drivers from our homepage.
      </p>
      <button
        type="button"
        onClick={onBackHome || (() => (window.location.href = '/'))}
        className="px-6 py-3 bg-neutral-950 hover:bg-neutral-800 text-white rounded-full text-sm font-semibold transition-all shadow-sm cursor-pointer"
      >
        Return to Homepage
      </button>
    </div>
  );
}
