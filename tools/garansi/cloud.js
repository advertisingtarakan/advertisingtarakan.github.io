(() => {
'use strict';
let client, data, busy=false;
const $=id=>document.getElementById(id);
const fail=e=>e?.message||String(e);
async function refresh(){const {data:row,error}=await client.from('warranty_state').select('*').eq('id',1).single();if(error)throw Error('Database tidak dapat dibaca. Periksa akses staf dan setup SQL: '+error.message);data=row;return row}
async function commit(op,payload){if(busy)throw Error('Penyimpanan sedang berlangsung.');busy=true;try{const {data:row,error}=await client.rpc('warranty_commit',{p_expected:data.revision,p_op:op,p_payload:payload});if(error)throw Error(error.message);if(!row||typeof row.revision!=='number')throw Error('Respons database tidak valid. Muat ulang untuk mengecek hasil.');data=row;return row;}finally{busy=false}}
async function start(run){const config=window.STARPRINT_CLOUD||{};const status=$('cloudStatus'), gate=$('cloudGate'), form=$('cloudLogin');const message=t=>status.textContent=t;
 if(!config.url||!config.publishableKey){message('Database belum dikonfigurasi. Ikuti PANDUAN-DATABASE.txt dan isi cloud-config.js.');form.hidden=true;return}
 if(!window.supabase){message('Library database gagal dimuat. Periksa internet dan muat ulang.');form.hidden=true;return}
 try{client=window.supabase.createClient(config.url,config.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}})}catch(e){message(fail(e));return}
 let ready=false;
 async function open(){await refresh();await run();ready=true;document.body.classList.remove('cloud-locked');gate.hidden=true;$('cloudBar').hidden=false;$('cloudAccount').textContent='Database online · '+(await client.auth.getSession()).data.session?.user.email;}
 form.onsubmit=async e=>{e.preventDefault();let b=$('cloudSubmit');b.disabled=true;message('Memeriksa akun…');try{const {error}=await client.auth.signInWithPassword({email:$('cloudEmail').value.trim(),password:$('cloudPassword').value});if(error)throw error;$('cloudPassword').value='';await open()}catch(e){message(fail(e));}finally{b.disabled=false}};
 $('cloudLogout').onclick=async()=>{document.body.classList.add('cloud-locked');const {error}=await client.auth.signOut();if(error){gate.hidden=false;message('Logout gagal: '+error.message);return}location.reload()};
 $('cloudReload').onclick=()=>location.reload();
 client.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'&&ready){document.body.classList.add('cloud-locked');location.reload()}});
 try{const {data:sessionData,error}=await client.auth.getSession();if(error)throw error;if(sessionData.session)await open();else message('Login dengan akun staf yang telah didaftarkan.');}catch(e){message(fail(e));}
}
window.WarrantyCloud={start,refresh,commit,get data(){if(!data)throw Error('Database belum siap');return data}};
})();
