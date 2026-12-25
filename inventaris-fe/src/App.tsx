
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api } from "./api";
import type { Category, Product, ProductInput } from "./types";
import "./App.css";

const emptyForm: ProductInput = {
  name: "",
  sku: "",
  description: "",
  price: 0,
  stock: 0,
  minStock: 5,
  categoryId: "",
};

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

function toMessage(e: unknown) {
  return e instanceof Error ? e.message : "Terjadi kesalahan";
}

// Mengubah teks Markdown sederhana dari Gemini menjadi elemen React.
function renderInline(text: string) {
  return text.split(/(\*\*.*?\*\*|`.*?`)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }

    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={index}>{part.slice(1, -1)}</code>;
    }

    return part;
  });
}

function MarkdownContent({ content }: { content: string }) {
  const lines = content.split("\n");
  const elements = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();

    if (!line) {
      index++;
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);

    if (heading) {
      const level = heading[1].length;
      const text = heading[2];

      elements.push(
        <div className={`markdown-heading markdown-h${level}`} key={index}>
          {renderInline(text)}
        </div>,
      );
      index++;
      continue;
    }

    if (/^[-*+]\s+/.test(line)) {
      const items = [];

      while (index < lines.length && /^[-*+]\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^[-*+]\s+/, ""));
        index++;
      }

      elements.push(
        <ul key={`ul-${index}`}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+[.)]\s+/.test(line)) {
      const items = [];

      while (index < lines.length && /^\d+[.)]\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^\d+[.)]\s+/, ""));
        index++;
      }

      elements.push(
        <ol key={`ol-${index}`}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    elements.push(
      <p key={index}>{renderInline(line)}</p>,
    );
    index++;
  }

  return <div className="markdown-content">{elements}</div>;
}

function App() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [form, setForm] = useState<ProductInput>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newCategory, setNewCategory] = useState("");
  const [error, setError] = useState("");

  const [aiMessage, setAiMessage] = useState("");
  const [aiAnswer, setAiAnswer] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");

  const [analytics, setAnalytics] = useState("");
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");
  const [generatedAt, setGeneratedAt] = useState("");

  async function loadCategories() {
    setCategories(await api.getCategories());
  }

  async function loadProducts() {
    setProducts(
      await api.getProducts({
        search,
        categoryId: filterCategory,
        lowStock: lowOnly,
      }),
    );
  }

  useEffect(() => {
    api
      .getCategories()
      .then(setCategories)
      .catch((e) => setError(toMessage(e)));
  }, []);

  useEffect(() => {
    api
      .getProducts({ search, categoryId: filterCategory, lowStock: lowOnly })
      .then(setProducts)
      .catch((e) => setError(toMessage(e)));
  }, [search, filterCategory, lowOnly]);

  async function handleAskAi(e: FormEvent) {
    e.preventDefault();

    if (!aiMessage.trim() || aiLoading) return;

    setAiLoading(true);
    setAiError("");
    setAiAnswer("");

    try {
      const result = await api.askAi(aiMessage.trim());
      setAiAnswer(result.answer);
      setAiMessage("");
    } catch (err) {
      setAiError(toMessage(err));
    } finally {
      setAiLoading(false);
    }
  }

  async function handleAnalytics() {
    if (analyticsLoading) return;

    setAnalyticsLoading(true);
    setAnalyticsError("");
    setAnalytics("");

    try {
      const result = await api.getAiAnalytics();
      setAnalytics(result.analysis);
      setGeneratedAt(result.generatedAt);
    } catch (err) {
      setAnalyticsError(toMessage(err));
    } finally {
      setAnalyticsLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    try {
      if (editingId) await api.updateProduct(editingId, form);
      else await api.createProduct(form);

      setForm(emptyForm);
      setEditingId(null);
      await Promise.all([loadProducts(), loadCategories()]);
    } catch (err) {
      setError(toMessage(err));
    }
  }

  function startEdit(p: Product) {
    setEditingId(p.id);
    setForm({
      name: p.name,
      sku: p.sku,
      description: p.description ?? "",
      price: p.price,
      stock: p.stock,
      minStock: p.minStock,
      categoryId: p.categoryId,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
  }

  async function handleDeleteProduct(p: Product) {
    if (!confirm(`Hapus produk "${p.name}"?`)) return;

    setError("");

    try {
      await api.deleteProduct(p.id);
      await Promise.all([loadProducts(), loadCategories()]);
    } catch (err) {
      setError(toMessage(err));
    }
  }

  async function handleAddCategory(e: FormEvent) {
    e.preventDefault();
    if (!newCategory.trim()) return;

    setError("");

    try {
      await api.createCategory(newCategory.trim());
      setNewCategory("");
      await loadCategories();
    } catch (err) {
      setError(toMessage(err));
    }
  }

  async function handleDeleteCategory(c: Category) {
    if (!confirm(`Hapus kategori "${c.name}"?`)) return;

    setError("");

    try {
      await api.deleteCategory(c.id);
      if (filterCategory === c.id) setFilterCategory("");
      await loadCategories();
    } catch (err) {
      setError(toMessage(err));
    }
  }

  return (
    <div className="container">
      <h1>Inventaris Toko</h1>

      {error && (
        <div className="error">
          {error}
          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      <section className="card ai-card">
        <div className="ai-header">
          <div>
            <span className="ai-label">POWERED BY GOOGLE GEMINI</span>
            <h2>✨ AI Inventory Assistant</h2>
            <p>
              Asisten AI untuk membantu memahami kondisi inventaris
              dan memberikan rekomendasi pengelolaan stok.
            </p>
          </div>
        </div>

        <form className="ai-form" onSubmit={handleAskAi}>
          <label htmlFor="ai-message">
            Tanyakan sesuatu tentang inventaris
          </label>

          <div className="ai-input-group">
            <input
              id="ai-message"
              type="text"
              placeholder="Contoh: Produk apa yang perlu segera di-restock?"
              value={aiMessage}
              onChange={(e) => setAiMessage(e.target.value)}
              disabled={aiLoading}
              maxLength={2000}
            />

            <button type="submit" disabled={aiLoading || !aiMessage.trim()}>
              {aiLoading ? "Memproses..." : "Tanya AI"}
            </button>
          </div>
        </form>

        {aiLoading && (
          <div className="ai-loading">
            <span className="ai-spinner"></span>
            Gemini sedang menganalisis pertanyaan kamu...
          </div>
        )}

        {aiError && (
          <div className="error ai-error">
            {aiError}
            <button onClick={() => setAiError("")}>×</button>
          </div>
        )}

        {aiAnswer && (
          <div className="ai-response">
            <h3>✨ Jawaban Gemini</h3>
            <MarkdownContent content={aiAnswer} />
          </div>
        )}

        <div className="ai-suggestions">
          <span>Contoh pertanyaan:</span>

          <button
            type="button"
            onClick={() =>
              setAiMessage("Berapa jumlah seluruh produk yang tersedia?")
            }
          >
            Jumlah seluruh produk
          </button>

          <button
            type="button"
            onClick={() =>
              setAiMessage("Produk apa saja yang stoknya menipis?")
            }
          >
            Produk stok menipis
          </button>

          <button
            type="button"
            onClick={() =>
              setAiMessage("Kategori apa yang memiliki produk terbanyak?")
            }
          >
            Analisis kategori
          </button>
        </div>
      </section>

      <section className="card ai-card analytics-card">
        <div className="analytics-heading">
          <div>
            <span className="ai-label">AI POWERED ANALYSIS</span>
            <h2>📊 Analisis Inventaris</h2>
            <p>
              Dapatkan ringkasan kondisi stok dan rekomendasi
              restock berdasarkan data inventaris terkini.
            </p>
          </div>

          <button
            type="button"
            className="analytics-button"
            onClick={handleAnalytics}
            disabled={analyticsLoading}
          >
            {analyticsLoading ? "Menganalisis..." : "✨ Analisis Inventaris"}
          </button>
        </div>

        {analyticsLoading && (
          <div className="ai-loading">
            <span className="ai-spinner"></span>
            Gemini sedang menganalisis seluruh data inventaris...
          </div>
        )}

        {analyticsError && (
          <div className="error ai-error">
            {analyticsError}
            <button onClick={() => setAnalyticsError("")}>×</button>
          </div>
        )}

        {analytics && (
          <div className="ai-response analytics-response">
            <h3>📈 Hasil Analisis Gemini</h3>
            <MarkdownContent content={analytics} />

            {generatedAt && (
              <small className="ai-timestamp">
                Terakhir dianalisis:{" "}
                {new Date(generatedAt).toLocaleString("id-ID")}
              </small>
            )}
          </div>
        )}

        {!analytics && !analyticsLoading && !analyticsError && (
          <div className="analytics-empty">
            Klik tombol Analisis Inventaris untuk mendapatkan
            laporan kondisi inventaris dari Gemini.
          </div>
        )}
      </section>

      <section className="card">
        <h2>Kategori</h2>

        <form className="row" onSubmit={handleAddCategory}>
          <input
            placeholder="Nama kategori baru"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
          />
          <button type="submit">Tambah</button>
        </form>

        <div className="chips">
          {categories.map((c) => (
            <span className="chip" key={c.id}>
              {c.name} ({c._count?.products ?? 0})
              <button
                title="Hapus kategori"
                onClick={() => handleDeleteCategory(c)}
              >
                ×
              </button>
            </span>
          ))}

          {categories.length === 0 && <em>Belum ada kategori.</em>}
        </div>
      </section>

      <section className="card">
        <h2>{editingId ? "Edit Produk" : "Tambah Produk"}</h2>

        <form className="grid" onSubmit={handleSubmit}>
          <label>
            Nama
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>

          <label>
            SKU
            <input
              required
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
            />
          </label>

          <label>
            Kategori
            <select
              required
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            >
              <option value="">Pilih kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Harga (Rp)
            <input
              type="number"
              min={0}
              value={form.price}
              onChange={(e) =>
                setForm({ ...form, price: Number(e.target.value) })
              }
            />
          </label>

          <label>
            Stok
            <input
              type="number"
              min={0}
              value={form.stock}
              onChange={(e) =>
                setForm({ ...form, stock: Number(e.target.value) })
              }
            />
          </label>

          <label>
            Batas stok menipis
            <input
              type="number"
              min={0}
              value={form.minStock}
              onChange={(e) =>
                setForm({ ...form, minStock: Number(e.target.value) })
              }
            />
          </label>

          <label className="full">
            Deskripsi
            <input
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
            />
          </label>

          <div className="full row">
            <button type="submit">
              {editingId ? "Simpan Perubahan" : "Tambah Produk"}
            </button>

            {editingId && (
              <button type="button" className="secondary" onClick={cancelEdit}>
                Batal
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="card">
        <h2>Daftar Produk</h2>

        <div className="row filters">
          <input
            placeholder="Cari nama produk..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
          >
            <option value="">Semua kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <label className="check">
            <input
              type="checkbox"
              checked={lowOnly}
              onChange={(e) => setLowOnly(e.target.checked)}
            />
            Stok menipis saja
          </label>
        </div>

        <table>
          <thead>
            <tr>
              <th>Nama</th>
              <th>SKU</th>
              <th>Kategori</th>
              <th>Harga</th>
              <th>Stok</th>
              <th></th>
            </tr>
          </thead>

          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{p.sku}</td>
                <td>{p.category.name}</td>
                <td>{rupiah.format(p.price)}</td>
                <td>
                  {p.stock}
                  {p.stock <= p.minStock && (
                    <span className="badge">Menipis</span>
                  )}
                </td>
                <td className="actions">
                  <button className="secondary" onClick={() => startEdit(p)}>
                    Edit
                  </button>

                  <button
                    className="danger"
                    onClick={() => handleDeleteProduct(p)}
                  >
                    Hapus
                  </button>
                </td>
              </tr>
            ))}

            {products.length === 0 && (
              <tr>
                <td colSpan={6}>
                  <em>Tidak ada produk.</em>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}

export default App;