"use client";

import { motion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { PRODUCT_IMAGES } from "@/lib/data";
import Reveal from "@/components/Reveal";

const ITEMS = [
  { key: "winterGloves", label: "Gants thermiques d’hiver", src: PRODUCT_IMAGES.winterGloves, href: "/produits/gants-thermiques-hiver" },
  { key: "heatedScarf", label: "Écharpe chauffante", src: PRODUCT_IMAGES.heatedScarf, href: "/produit/duo" },
  { key: "thermalSocks", label: "Chaussettes thermiques", src: PRODUCT_IMAGES.thermalSocks, href: "/produit/kit-grand-froid" },
];

export default function ProductGallery() {
  return (
    <section className="px-6 md:px-12 py-24 max-w-7xl mx-auto">
      <Reveal className="text-center mb-14">
        <span className="font-mono text-xs uppercase tracking-widest text-gold-deep">
          Le matériel
        </span>
        <h2 className="font-display font-bold text-3xl md:text-4xl mt-3">
          Regarde-le d'un peu plus près
        </h2>
      </Reveal>

      <div className="grid md:grid-cols-3 gap-6">
        {ITEMS.map((item, i) => (
          <Reveal key={item.key} delay={i * 0.12}>
            <Link href={item.href}>
              <motion.div
                whileHover={{ y: -6 }}
                className="group relative aspect-square cursor-pointer overflow-hidden rounded-2xl border border-line bg-[#F2EFE6]"
              >
                <motion.div
                  className="w-full h-full"
                  whileHover={{ scale: 1.08 }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                >
                  <Image
                    src={item.src}
                    alt={item.label}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-contain p-5"
                    unoptimized
                  />
                </motion.div>
                <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-transparent to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-5">
                  <p className="font-display font-semibold text-lg text-[#F5F7FB]">{item.label}</p>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-gold-strong mt-1">
                    Voir la fiche →
                  </p>
                </div>
              </motion.div>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
