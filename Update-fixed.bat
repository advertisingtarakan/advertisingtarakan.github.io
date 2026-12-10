@echo off
cd /d "%~dp0"

echo ================================
echo      UPDATE ADVERTISING
echo ================================
echo.

git status
git add .
git commit -m "Update Fitur"

rem Coba sampai 5 kali: ambil perubahan terbaru (upload/hapus foto dari website), lalu kirim.
rem Kalau di sela-sela ada upload baru dari website, push ditolak -> otomatis diulang.
set /a TRY=0
:ulang
set /a TRY+=1
echo.
echo [Percobaan %TRY%/5] Mengambil perubahan terbaru dari GitHub...
git pull --rebase origin main
if errorlevel 1 (
  echo.
  echo ================================
  echo  GAGAL MENGGABUNGKAN PERUBAHAN
  echo  Ada bentrok file. Jalankan: git rebase --abort
  echo  lalu hubungi admin / minta bantuan.
  echo ================================
  pause
  exit /b 1
)

echo [Percobaan %TRY%/5] Mengirim ke GitHub...
git push origin main
if errorlevel 1 (
  if %TRY% LSS 5 (
    echo Ada perubahan baru di GitHub saat mengirim, mengulang dalam 3 detik...
    timeout /t 3 /nobreak >nul
    goto ulang
  )
  echo.
  echo ================================
  echo  GAGAL MENGIRIM setelah 5 kali percobaan.
  echo  Tunggu upload foto selesai, lalu jalankan file ini lagi.
  echo ================================
  pause
  exit /b 1
)

echo.
echo ================================
echo   SELESAI - situs ter-update
echo   (tampil di website +/- 1-3 menit)
echo ================================
pause
