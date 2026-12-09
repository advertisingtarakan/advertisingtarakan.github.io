@echo off
cd /d "%~dp0"

echo ================================
echo      UPDATE ADVERTISING
echo ================================
echo.

git status
git add .
git commit -m "Update Fitur"

echo.
echo Mengambil perubahan terbaru dari GitHub (upload/hapus foto dari website)...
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

git push origin main

echo.
echo ================================
echo          SELESAI
echo ================================
pause
