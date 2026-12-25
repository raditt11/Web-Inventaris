
import {
  BadGatewayException,
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

const MODEL =
  process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'; 

@Injectable()
export class AiService {
  constructor(private readonly prisma: PrismaService) {}

  // Mengambil data inventaris dari database
  private async getInventoryContext() {
    const [products, categories] = await Promise.all([
      this.prisma.product.findMany({
        include: { category: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.category.count(),
    ]);

    const lowStock = products.filter(
      (p) => p.stock <= p.minStock,
    );

    const totalUnits = products.reduce(
      (sum, p) => sum + p.stock,
      0,
    );

    const inventoryValue = products.reduce(
      (sum, p) => sum + p.stock * p.price,
      0,
    );

    return {
      summary: {
        totalProducts: products.length,
        totalCategories: categories,
        totalUnits,
        lowStockCount: lowStock.length,
        inventoryValue,
      },

      lowStockProducts: lowStock.map((p) => ({
        name: p.name,
        sku: p.sku,
        category: p.category.name,
        stock: p.stock,
        minStock: p.minStock,
        suggestedAdditionalUnits: Math.max(
          p.minStock * 2 - p.stock,
          0,
        ),
      })),

      products: products.map((p) => ({
        name: p.name,
        sku: p.sku,
        category: p.category.name,
        price: p.price,
        stock: p.stock,
        minStock: p.minStock,
        description: p.description,
      })),
    };
  }

  // Mengirim prompt ke Google Gemini API
  private async askGemini(prompt: string) {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new ServiceUnavailableException(
        'GEMINI_API_KEY belum diatur. Tambahkan API Key pada file .env backend.',
      );
    }

    let response: Response;

    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: prompt }],
              },
            ],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 1200,
            },
          }),
          signal: AbortSignal.timeout(30000),
        },
      );
    } catch {
      throw new BadGatewayException(
        'Tidak dapat terhubung ke layanan Gemini.',
      );
    }

    const result = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
      error?: {
        message?: string;
      };
    };

    if (!response.ok) {
      if (
        response.status === 400 ||
        response.status === 403
      ) {
        throw new InternalServerErrorException(
          `Gemini menolak permintaan: ${
            result.error?.message ??
            'Periksa API Key dan konfigurasi model.'
          }`,
        );
      }

      throw new BadGatewayException(
        result.error?.message ??
        'Gemini gagal memproses permintaan.',
      );
    }

    const answer = result.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? '')
      .join('')
      .trim();

    if (!answer) {
      throw new BadGatewayException(
        'Gemini tidak memberikan jawaban.',
      );
    }

    return answer;
  }

  // Fitur AI Chatbot
  async chat(message: string) {
    const inventory = await this.getInventoryContext();

    const prompt = `
Kamu adalah Inventaris AI, asisten untuk aplikasi manajemen inventaris toko.

Jawab dalam bahasa Indonesia yang jelas, ringkas, dan praktis.

Gunakan HANYA data inventaris dalam JSON berikut untuk menyatakan fakta.
Jangan mengarang produk, stok, harga, atau transaksi.
Jika informasi tidak tersedia, katakan demikian.

Untuk rekomendasi restock, jelaskan bahwa jumlah saran
adalah estimasi dan perlu disesuaikan dengan penjualan
serta lead time pemasok.

DATA INVENTARIS:
${JSON.stringify(inventory)}

PERTANYAAN PENGGUNA:
${message}
`;

    return {
      answer: await this.askGemini(prompt),
    };
  }

  // Fitur AI Inventory Analytics
  async analytics() {
    const inventory = await this.getInventoryContext();

    const prompt = `
Analisis data inventaris berikut sebagai konsultan
operasional toko.

Jawab dalam bahasa Indonesia dengan format Markdown
dan bagian:

1. Ringkasan Kondisi
2. Produk yang Perlu Diperhatikan
3. Rekomendasi Restock
4. Catatan

Sebutkan angka dan nama produk hanya jika ada dalam data.
Jangan mengarang riwayat penjualan atau tren.

Estimasi jumlah restock bukan keputusan pembelian final.

Jika tidak ada stok menipis, nyatakan dengan jelas.

DATA INVENTARIS:
${JSON.stringify(inventory)}
`;

    return {
      analysis: await this.askGemini(prompt),
      generatedAt: new Date().toISOString(),
    };
  }
}