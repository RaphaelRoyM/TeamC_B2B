import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

type Props = { images: string[]; alt: string }

const arrow = 'absolute top-1/2 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#1F2A33] shadow md:flex'

export default function ImageCarousel({ images, alt }: Props) {
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const go = (dir: number) => track.current?.scrollBy({ left: dir * track.current.clientWidth, behavior: 'smooth' })

  return (
    <div className="relative overflow-hidden rounded-md bg-[#dfe4e6]">
      <div
        ref={track}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {images.map((src, i) => (
          <img key={src} src={src} alt={`${alt}, photo ${i + 1} of ${images.length}`} loading="lazy" className="aspect-square w-full shrink-0 snap-center object-cover" />
        ))}
      </div>
      {images.length > 1 && (
        <>
          <button type="button" aria-label="Previous photo" className={`${arrow} left-2`} onClick={() => go(-1)}><ChevronLeft size={20} aria-hidden /></button>
          <button type="button" aria-label="Next photo" className={`${arrow} right-2`} onClick={() => go(1)}><ChevronRight size={20} aria-hidden /></button>
          <div className="pointer-events-none absolute bottom-2 flex w-full justify-center gap-1.5" aria-hidden>
            {images.map((_, i) => <span key={i} className={`size-2 rounded-full ${i === index ? 'bg-[#2F4858]' : 'bg-white/80'}`} />)}
          </div>
        </>
      )}
    </div>
  )
}
