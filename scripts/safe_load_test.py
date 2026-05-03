import asyncio
import time

import httpx

API_URL = "http://localhost:8000/transactions"
USER_ID = "stress_test_user"
TOTAL_REQUESTS = 2000  # Toplam gönderilecek işlem sayısı
MAX_CONCURRENT = 50  # Aynı anda havada olacak maksimum istek sayısı (Bouncer/Semafor)

success_count = 0
fail_count = 0


async def send_transaction(client, i, semaphore):
    global success_count, fail_count

    # Semafor kilidini al (eğer içeride 50 kişi varsa, 51. kişi burada bekler)
    async with semaphore:
        payload = {
            "user_id": USER_ID,
            "amount": 100.0 + (i % 10),  # Biraz değişiklik olsun
            "location": "Istanbul",
        }
        try:
            response = await client.post(API_URL, json=payload, timeout=10.0)
            if response.status_code == 201:
                success_count += 1
            else:
                fail_count += 1
        except Exception as e:
            fail_count += 1


async def main():
    semaphore = asyncio.Semaphore(MAX_CONCURRENT)

    print(f"--- STRESS TEST BAŞLIYOR ---")
    print(f"Toplam İstek: {TOTAL_REQUESTS}")
    print(f"Eşzamanlı (Concurrent) Sınır: {MAX_CONCURRENT}")

    # httpx client'ı connection pool limitlerini artırarak açıyoruz
    limits = httpx.Limits(
        max_connections=MAX_CONCURRENT + 10, max_keepalive_connections=MAX_CONCURRENT
    )

    async with httpx.AsyncClient(limits=limits) as client:
        start_time = time.time()

        # Tüm task'leri listeye ekle (ama semafor sayesinde hepsi aynı anda API'ye gitmeyecek)
        tasks = [send_transaction(client, i, semaphore) for i in range(TOTAL_REQUESTS)]
        await asyncio.gather(*tasks)

        duration = time.time() - start_time
        rps = TOTAL_REQUESTS / duration if duration > 0 else 0

        print("\n--- TEST SONUÇLARI ---")
        print(f"Süre: {duration:.2f} saniye")
        print(f"Başarılı: {success_count}")
        print(f"Başarısız: {fail_count}")
        print(f"Hız: {rps:.2f} İstek/Saniye (RPS)")


if __name__ == "__main__":
    asyncio.run(main())
