// Endereço e chave PÚBLICA (publishable) do Supabase. A chave pública pode ficar aqui:
// os dados só saem pelas funções tarefas_abrir e tarefas_marcar, que exigem a chave pessoal de cada pessoa.
window.KF = Object.assign({
  url: 'https://jmaghjeoucunvidtqeke.supabase.co',
  key: 'sb_publishable_RB7c1VQWHNlY99e5hHSURA_y4CAUWC7',
  atualizarSegundos: 20,
  fechamento: '16:30',
  vapid: 'BGxI-arD4kX6FSROlZj8pUXLT7jdIhlDNjtfotutrPp88VjKW4eCMNE7jykoFGHpiTsk9vMlhsWtGpCVv-dlzfc', // chave PÚBLICA dos lembretes no celular (a privada fica só no banco)
}, window.KF_TESTE || {});
