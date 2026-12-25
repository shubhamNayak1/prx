"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneShell } from "@/components/PhoneShell";
import { TopBar } from "@/components/TopBar";
import { ProductForm } from "@/components/ProductForm";
import { auth, AuthUser } from "@/lib/auth";
import { productsApi } from "@/lib/products";

export default function NewProductPage() {
  const router = useRouter();
  const [me, setMe] = useState<AuthUser | null>(null);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace("/login"); return; }
    if (u.role !== "ADMIN") { router.replace("/products"); return; }
    setMe(u);
  }, [router]);

  if (!me) return null;

  return (
    <PhoneShell
      topBar={
        <TopBar
          title="New product"
          trailing={
            <button onClick={() => router.push("/products")} className="text-sm text-[color:var(--primary)] font-medium">
              Cancel
            </button>
          }
        />
      }
    >
      <ProductForm
        submitLabel="Create product"
        onSubmit={async (input) => {
          const { product } = await productsApi.create(input);
          router.replace(`/products/${product.id}`);
        }}
        onCancel={() => router.push("/products")}
      />
    </PhoneShell>
  );
}
