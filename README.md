# PraiseApp

Sistema web para acompanhar treinos de canto, aquecer a voz e compartilhar covers. Feito com Vue 3, Vite e Supabase.

As telas ficam em `src/views` e usam Vue Router: `/login`, `/dashboard`, `/ranking`, `/train`, `/warmup`, `/covers` e `/admin`. A raiz `/` redireciona para o login; as outras páginas exigem sessão autenticada, e `/admin` também exige o papel `admin`.

## Executar localmente

```sh
npm install
npm run dev
```

Sem configuração do Supabase, use **Explorar demonstração** na tela de login. Os registros e interações da demonstração ficam salvos neste navegador.

## Conectar ao Supabase

1. Crie um projeto no [Supabase](https://supabase.com/).
2. Copie `.env.example` para `.env` e preencha a URL do projeto e a chave publishable.
3. No SQL Editor do Supabase, execute `supabase/schema.sql`.
4. Publique a função administrativa com `supabase functions deploy admin-users`.
5. Reinicie o servidor do Vite para carregar as variáveis de ambiente.

O schema cria as tabelas de perfil, sessões de treino, covers, curtidas e comentários, além do bucket privado `training-photos`. Row Level Security restringe treinos e fotos ao usuário dono; covers e interações ficam visíveis à comunidade.

A página de Administração só aparece para perfis com `role = 'admin'`. Para promover o primeiro administrador, execute no SQL Editor depois que a conta estiver cadastrada:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'admin@exemplo.com');
```

A listagem e as alterações de contas passam pela Edge Function `admin-users`, que verifica novamente o papel do solicitante. O endpoint impede que um administrador exclua a própria conta ou o último administrador. A chave `service_role` é usada apenas no ambiente do Supabase e nunca deve ser adicionada ao `.env` do Vite.

> Use a chave publishable no frontend. Nunca coloque a chave `service_role` em uma variável `VITE_` ou em código enviado ao navegador.

## Funcionalidades


- `/routines` reúne rotinas pessoais, uma biblioteca editorial inicial e o histórico de sessões. As tabelas `training_routines`, `routine_exercises` e `routine_training_sessions` são criadas por `supabase/schema.sql`; a biblioteca pública ainda usa exemplos locais.

- Login e cadastro por e-mail com Supabase Auth.
- Visão geral com treinos da semana, pontos, sequência de dias, gráfico e sugestão de prática.
- Ranking com pontuação total, nos últimos 30 dias e nos últimos 7 dias.
- Registro de treino com tipo, duração e foto opcional.
- Vocalizes para baixo, barítono, tenor, contralto, mezzo-soprano e soprano.
- Timeline de covers com links de vídeo, curtidas e comentários.

Na área **Aquecer voz**, os botões abrem pesquisas de vocalizes no YouTube para o registro selecionado. Na área **Covers**, links do YouTube e Vimeo são exibidos como players incorporados quando o formato permite.
