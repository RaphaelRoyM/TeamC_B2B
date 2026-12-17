import { useState, type ReactNode } from 'react'

type Props = {
  images: string[]
  alt: string
  overlay?: ReactNode
}


export default function ProductGallery({ images, alt, overlay }: Props) {
  const [index, setIndex] = useState(0)
  const active = Math.min(index, images.length - 1)

  return (
    <div className="space-y-3">
      <div className="group relative overflow-hidden rounded-md bg-white">
        <img src={images[active]} alt={`${alt}, photo ${active + 1} of ${images.length}`} className="aspect-square w-full object-contain" />
        {overlay && (
          <div className="absolute right-3 top-3 z-10 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
            {overlay}
          </div>
        )}
      </div>

      {images.length > 1 && (
        <ul className="flex flex-wrap justify-center gap-3" aria-label="Product photos">
          {images.map((src, n) => (
            <li key={`${n}-${src}`}>
              <button
                type="button"
                onClick={() => setIndex(n)}
                aria-label={`Show photo ${n + 1} of ${images.length}`}
                aria-current={n === active}
                className={`size-14 overflow-hidden rounded-full border-2 bg-white p-0 ${
                  n === active ? 'border-[#2F4858] ring-2 ring-[#F2B705]' : 'border-transparent opacity-80 hover:opacity-100'}`}
              >
                <img src={src} alt="" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
