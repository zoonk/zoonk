import { type MindMapChapter } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";

/**
 * Chapters as production passes them to the task (`loadMindMapSource`): each written lesson's
 * teaching screens and map sentences. The Portuguese ones are published Library chapters read
 * through the staff CLI on 9 Dec 2026. The Library had no written English teaching lessons then,
 * so the English ones group lessons the shared lesson writer (Opus 5.5) wrote for the
 * lesson-writer eval.
 */
export const CHAPTERS = {
  "en-heart-chambers-thin-lesson": {
    description: "How the heart moves blood around the body.",
    language: "en",
    lessons: [
      {
        canDo: "Name the four chambers of the heart and what each one does",
        screens: [
          {
            text: "Your heart has four hollow rooms, called **chambers**. The two on top, the atria, take blood in. The two below, the ventricles, pump it out. The left ventricle pumps blood to your whole body. A wall, the septum, keeps the left and right sides apart. Seen from the front, the heart's left side is on your right.",
            title: "Four rooms, two sides",
          },
        ],
        summary: [
          "The heart has four hollow rooms, called chambers.",
          "The two atria sit on top and take blood in.",
          "The two ventricles sit below and pump blood out, and the left ventricle pumps it to the whole body.",
          "The septum is a wall that keeps the heart's left and right sides apart.",
          "When you see a heart from the front, its left side is on your right.",
        ],
        title: "The chambers of the heart",
      },
    ],
    objectives: ["Name the four chambers of the heart and what each one does"],
    title: "The circulatory system",
  },
  "en-particle-in-a-box": {
    description:
      "Solve the Schrödinger equation for a simple potential and read what its solutions say.",
    language: "en",
    lessons: [
      {
        canDo: "Derive and use the quantized energy levels of a particle in a box",
        screens: [
          {
            text: String.raw`Inside a box from $x = 0$ to $x = L$, the particle feels no force: $V = 0$. Outside, $V = \infty$, so it can never be there and $\psi = 0$. Because $\psi$ must be continuous, it has to reach zero at both walls: $\psi(0) = 0$ and $\psi(L) = 0$, like a guitar string pinned at both ends. These are the **boundary conditions**.`,
            title: "A box with infinite walls",
          },
          {
            text: String.raw`Inside, with $V = 0$, the Schrödinger equation becomes $-\frac{\hbar^2}{2m}\psi'' = E\psi$, or $\psi'' = -k^2\psi$ with $k = \sqrt{2mE}/\hbar$. Its solutions oscillate like a vibrating string: $\psi(x) = A\sin kx + B\cos kx$. Here $k$ is the **wavenumber**, $2\pi$ divided by the wavelength.`,
            title: "The wave inside the box",
          },
          {
            text: String.raw`With $B = 0$, the wave is $\psi = A\sin kx$. Apply $\psi(L) = 0$ and find which energies the particle can have. At $x = L$ the wave must vanish. $A$ can't be zero, or there would be no particle at all, so the sine itself must be zero. Sine is zero only at whole multiples of $\pi$, so $kL$ must be one of them. Only these evenly spaced wavenumbers fit. If $n = 0$, then $k = 0$ and $\psi$ is zero everywhere, so there's no particle. A negative $n$ only flips the sign of $\psi$, which is the same state. That leaves $n = 1, 2, 3, \dots$ Solve $k = \sqrt{2mE}/\hbar$ for the energy and put in each allowed $k_n$. Since $\hbar = h/2\pi$, the factor $\pi^2\hbar^2$ becomes $h^2/4$. Only energies $E_n = n^2h^2/(8mL^2)$ are allowed, so energy comes in steps that shrink as $1/L^2$ when the box widens. The lowest, $E_1$, is never zero. This is called the **zero-point energy**.`,
            title: "Pinning the far wall",
          },
          {
            text: String.raw`The particle must be somewhere in the box, so $\int_0^L |\psi|^2\,dx = 1$. That fixes $A = \sqrt{2/L}$: $\psi_n(x) = \sqrt{2/L}\,\sin(n\pi x/L)$. Each $\psi_n$ fits $n$ half-wavelengths into $L$, so it crosses zero $n - 1$ times inside. Those points are **nodes**. Energies climb as $n^2$: $E_1, 4E_1, 9E_1, 16E_1$.`,
            title: "Standing waves in the box",
          },
          {
            text: String.raw`An electron is trapped in a box with $L = 1.0$ nm. Find $E_1$ and $E_2$, and the wavelength of the photon it emits when it drops from $n = 2$ to $n = 1$. Put Planck's constant, the electron's mass and $L = 1.0 \times 10^{-9}$ m into the formula with $n = 1$. Divide by the charge of an electron to convert joules to electronvolts. The next level is $n = 2$, and energy grows as $n^2$, so it's four times higher. The photon carries away the gap between the two levels. Turn that energy into a wavelength with $\lambda = hc/\Delta E$, using $hc \approx 1240$ eV·nm. $E_1 \approx 0.38$ eV and $E_2 \approx 1.50$ eV, and the photon has $\lambda \approx 1100$ nm: just past red, in the near infrared.`,
            title: "An electron in a 1 nm box",
          },
        ],
        summary: [
          String.raw`The infinite walls force $\psi(0) = 0$ and $\psi(L) = 0$, which keeps only the sine and allows only wavenumbers $k_n = n\pi/L$.`,
          "A particle in a box can only have energies $E_n = n^2h^2/(8mL^2)$, which grow as $n^2$ and shrink as $1/L^2$ when the box widens.",
          String.raw`The lowest state of the box is $n = 1$ with $E_1 > 0$, because $n = 0$ would make $\psi$ zero everywhere.`,
          String.raw`Each state $\psi_n = \sqrt{2/L}\,\sin(n\pi x/L)$ fits $n$ half-wavelengths into the box and has $n - 1$ nodes inside.`,
        ],
        title: "Particle in a box",
      },
    ],
    objectives: ["Derive and use the quantized energy levels of a particle in a box"],
    title: "The Schrödinger equation",
  },
  "en-percent-and-interest": {
    description: "Work out how prices and savings change in percent.",
    language: "en",
    lessons: [
      {
        canDo: "Calculate how much a price changed in percent",
        screens: [
          {
            text: "A movie ticket goes from $20 to $25. The change is new minus old: $25 − $20 = $5. But $5 alone doesn't say how big the jump is. Adding $5 to a $20 ticket matters far more than adding $5 to a $500 TV.",
            title: "The change in dollars",
          },
          {
            text: "To judge a jump, ask how much changed for each dollar you started with. So divide the change by the original price, the one before the change. Then multiply by 100 to get a percent. This is called **percent change**.",
            title: "Compare with the start",
          },
          {
            text: "The movie ticket went from $20 to $25. By what percent did the price go up? First find the change: the new price minus the old one. Next, divide the change by the original price, $20, the price before the change. Finally, multiply by 100 to turn it into a percent. The ticket price went up 25%. Each dollar of the old price grew by 25 cents.",
            title: "Ticket price in percent",
          },
          {
            text: "A jacket goes from $80 to $60 in a sale. What is the percent change? Find the change, new minus old. It comes out negative because the price fell. We still divide by the starting price, $80, not by the new one. Multiply by 100 to get a percent. The minus sign means the price went down. The percent change is −25%. The jacket costs 25% less than before.",
            title: "A price that goes down",
          },
          {
            text: "Leah's sneakers drop 50%, from $100 to $50. A 50% rise on $50 adds only $25, so they cost $75. To get back to $100, the price must rise $50 on a base of $50. That's 50 ÷ 50 × 100 = 100%, because the starting value shrank.",
            title: "Why 50% up isn't enough",
          },
        ],
        summary: [
          "The change is the new price minus the old one, but dollars alone don't show how big a jump is.",
          "Percent change divides the change by the original price and multiplies by 100.",
          "When a price falls, the percent change has a minus sign, and you still divide by the starting price.",
          "After a 50% drop, a price needs a 100% rise to get back, because the rise is measured from the lower price.",
        ],
        title: "Percent change",
      },
      {
        canDo: "Work out how a balance grows with compound interest",
        screens: [
          {
            text: "Each year, the 10% interest gets added to Keisha's balance. So next year's 10% is taken on more money: $100 in year 1, $110 in year 2, $121 in year 3. This is called **compound interest**.",
            title: "Interest that earns interest",
          },
          {
            text: "Some accounts pay 10% of the first $1,000 every year, so it's always $100. This is called **simple interest**. Keisha would have $1,300 after 3 years, not $1,331.\n\n| Year | Simple | Compound |\n|---|---:|---:|\n| 1 | $1,100 | $1,100 |\n| 2 | $1,200 | $1,210 |\n| 3 | $1,300 | $1,331 |\n",
            title: "Interest on the start only",
          },
        ],
        summary: [
          "With compound interest, each year's interest is added to the balance, so next year's interest is taken on more money.",
          "Simple interest pays the same amount every year, taken only on the first money you put in, so it ends lower than compound interest.",
        ],
        title: "Compound interest",
      },
    ],
    objectives: [
      "Calculate how much a price changed in percent",
      "Work out how a balance grows with compound interest",
    ],
    title: "Percentages and money",
  },
  "en-python-first-steps": {
    description: "Install Python on Windows and write your first loops.",
    language: "en",
    lessons: [
      {
        canDo: "Run a line of Python in the Windows terminal",
        screens: [
          {
            text: "Python is free. On python.org, open Downloads and click the Windows button. That gets you the installer, the program that sets Python up. Skip other sites, because their copies can carry viruses.",
            title: "Get Python from python.org",
          },
          {
            text: "Open the installer. Before you click Install Now, tick _Add python.exe to PATH_. The terminal only runs programs it can find, and it looks in a list of folders. This list is called **PATH**.",
            title: "Tick the PATH box",
          },
          {
            text: "Make sure Python works on your laptop. Open Terminal from the Start menu. Type `python --version` and read Python 3.x. Type `python`, then `print('Hello')` to see Hello. Leave with `exit()`. Python runs, so it's ready for your scripts.",
            title: "Check that Python runs",
          },
        ],
        summary: [
          "You get the free Python installer for Windows from python.org, under Downloads, and not from other sites.",
          "The terminal looks for programs in a list of folders called PATH, so you tick Add python.exe to PATH before Install Now.",
          "Typing python --version in Terminal prints Python 3.x, and print('Hello') shows Hello, when Python works.",
        ],
        title: "Set up Python on Windows",
      },
      {
        canDo: "Make a Python loop run exactly the numbers you want",
        screens: [
          {
            text: "`range(1, 5)` counts from 1 and quits right before 5, so you get 1, 2, 3, 4. That second number is the **stop**, and it's never included. To reach 5, set the stop to 6. You get stop minus start numbers: 6 − 1 = 5.",
            title: "The stop is left out",
          },
        ],
        summary: [
          "range(start, stop) counts from start and quits right before stop, so range(1, 5) gives 1, 2, 3, 4.",
          "To make range reach a number, set the stop one higher, like range(1, 6) to reach 5.",
          "range(start, stop) gives stop minus start numbers, so range(1, 6) gives 6 − 1 = 5.",
        ],
        title: "Count with range() in Python",
      },
    ],
    objectives: [
      "Run a line of Python in the Windows terminal",
      "Make a Python loop run exactly the numbers you want",
    ],
    title: "Getting started with Python",
  },
  "pt-app-threats": {
    description: "Identifique ameaças a aplicações e priorize controles conforme o contexto.",
    language: "pt",
    lessons: [
      {
        canDo: "Distinguir confirmar uma identidade de permitir uma ação no aplicativo",
        screens: [
          {
            text: "Quando Tainá digita a senha, o sistema confere se ela é mesmo a dona da conta que diz ser. Só ela deveria saber aquela senha. Essa conferência da identidade se chama **autenticação**.",
            title: "Provar quem você é",
          },
          {
            text: "A cada pedido, o sistema consulta as regras do momento: Tainá pode aprovar pagamentos? Agora, não. Essa consulta é a **autorização**. Estar conectada só mostra quem ela é e não guarda uma permissão retirada.",
            title: "Conferir o que você pode fazer",
          },
          {
            text: "Na empresa de Tainá, só gestores podem aprovar pagamentos. Saber quem fez o pedido não basta: o sistema precisa impedir a operação de quem não é gestor. Fazer valer essa regra é o **controle de acesso**.",
            title: "Barrar quem não pode",
          },
          {
            text: "Imagine que o botão _Aprovar_ some da tela de quem não é gestor. Mesmo assim, alguém pode mandar o pedido direto ao servidor, o computador da empresa que executa as operações. Por isso a permissão precisa ser conferida no servidor, não só na tela.",
            title: "Esconder o botão não protege",
          },
          {
            text: "A loja virtual de uma farmácia deixa qualquer pessoa ver produtos e preços sem login. Ninguém é identificado, e está tudo certo, porque a regra da loja libera essa consulta. Falta de autenticação não torna um acesso indevido quando a regra libera esse acesso para todos.",
            title: "Acesso livre também é regra",
          },
          {
            text: "Davi trabalha no estoque e não pode aprovar compras. Se o sistema pede a senha dele outra vez antes da aprovação, só confirma de novo que é Davi. A permissão continua faltando, então a compra deve ser negada.",
            title: "Senha de novo não dá permissão",
          },
        ],
        summary: [
          "A autenticação confere se a pessoa é mesmo quem diz ser, por exemplo pela senha.",
          "A autorização consulta, a cada pedido, as regras do momento para saber se aquela conta pode fazer a ação.",
          "O controle de acesso faz valer as regras, impedindo a operação de quem não tem permissão.",
          "A permissão precisa ser conferida no servidor, porque esconder um botão na tela não impede que o pedido chegue até ele.",
          "Uma regra pode liberar acesso sem login, e pedir a senha de novo só confirma a identidade, sem dar uma permissão que falta.",
        ],
        title: "Autenticação e autorização em aplicações",
      },
    ],
    objectives: [
      "Modelar e priorizar ameaças",
      "Distinguir autenticação de autorização",
      "Avaliar controles de acesso e defesa em profundidade",
    ],
    title: "Ameaças e controles de aplicações",
  },
  "pt-distributed-tracing": {
    description:
      "Use sinais operacionais para investigar falhas e orientar decisões sobre serviços.",
    language: "pt",
    lessons: [
      {
        canDo: "Relacionar registros de serviços à mesma solicitação",
        screens: [
          {
            text: "Para gerar o relatório da Thaís, o sistema faz operações menores: confere permissões, consulta arquivos e monta o documento. Cada operação registrada com seu início e sua duração é um **span**. Um mesmo serviço pode gerar vários spans na mesma solicitação.",
            title: "Cada operação vira um span",
          },
          {
            text: "Reunir os registros num só lugar não cria um elo que nunca foi enviado. Para ligar seus spans, relatório e armazenamento precisam gravar o mesmo valor, que identifica o rastro inteiro. Esse valor é o **trace_id**. O horário não prova nada, porque outros usuários agem no mesmo segundo.",
            title: "Um valor comum liga os spans",
          },
          {
            text: "Para gravar o mesmo trace_id, o armazenamento precisa recebê-lo. Por isso o relatório envia as referências do rastro junto com a chamada, normalmente em cabeçalhos HTTP. Assim, o armazenamento registra sua operação no mesmo rastro. Esse repasse se chama **propagação de contexto**.",
            title: "O contexto viaja com a chamada",
          },
          {
            text: "Às vezes o relatório não sai na hora: o pedido entra numa fila, e outro processo o executa minutos depois. Se a mensagem levar as referências do rastro nos seus metadados, esse processo continua o mesmo rastro. A espera e a troca de processo não quebram a correlação.",
            title: "Filas também levam o contexto",
          },
          {
            text: "No rastro do relatório, conferir permissões e ler o arquivo têm o mesmo trace_id, porque fazem parte da mesma solicitação. Para separar uma operação da outra, cada span ganha um identificador próprio, diferente dos demais. Esse identificador é o **span_id**.",
            title: "Cada operação tem seu id",
          },
          {
            text: "No rastro R4, o gateway abre o span a1 e chama o relatório, que abre o span b2. Cada span grava o span_id de quem o originou diretamente: b2 grava a1. Esse campo é o **parent_span_id**. O a1 não tem pai, então é a raiz do rastro.",
            title: "Quem originou cada span",
          },
          {
            text: "Estes spans foram registrados no mesmo segundo. Qual é o percurso da solicitação R4?\n\n| Serviço | span_id | trace_id | Pai |\n|---|---|---|---|\n| gateway | a1 | R4 | – |\n| relatório | b2 | R4 | a1 |\n| armazenamento | c3 | R4 | b2 |\n| perfil | d4 | Q7 | – | Primeiro, filtre pelo trace_id da solicitação. Só gateway, relatório e armazenamento têm R4. Depois, procure a raiz: dentro de R4, o único span sem pai é o a1, do gateway. Agora siga os pais. O b2 aponta para a1, e o c3 aponta para b2. O perfil, d4, ocorreu no mesmo segundo, mas tem trace_id Q7. Ele pertence a outra solicitação, então fica de fora. O percurso é gateway → relatório → armazenamento. O perfil não faz parte dessa solicitação.",
            title: "Reconstruindo o percurso R4",
          },
          {
            text: "Quando cada serviço grava o trace_id nos seus logs, uma busca por esse valor traz os eventos da mesma solicitação, vindos de serviços diferentes. Se o log também grava o span_id, você pode restringir a busca a uma única operação daquele rastro.",
            title: "Logs que levam o trace_id",
          },
        ],
        summary: [
          "Um span é uma operação registrada com início e duração, e um mesmo serviço pode gerar vários spans numa solicitação.",
          "O trace_id identifica o rastro inteiro e spans com o mesmo valor pertencem ao mesmo rastro, mas sem contexto propagado ou outra referência explícita, reunir registros ou comparar horários não demonstra que pertencem à mesma solicitação.",
          "As referências do rastro precisam acompanhar a chamada, em cabeçalhos HTTP ou nos metadados de uma mensagem na fila, para que o outro serviço registre sua operação no mesmo rastro.",
          "O span_id distingue cada operação do rastro, e o parent_span_id aponta o span que a originou diretamente, o que reconstrói o percurso a partir da raiz, o span sem pai.",
          "Logs que gravam o trace_id permitem buscar os eventos da mesma solicitação em vários serviços, e o span_id restringe a busca a uma única operação.",
        ],
        title: "Rastreamento distribuído: correlação entre serviços",
      },
    ],
    objectives: [
      "Interpretar sinais de observabilidade",
      "Definir medidas de confiabilidade",
      "Avaliar alertas e fatores de incidentes",
    ],
    title: "Observabilidade e confiabilidade",
  },
  "pt-privacy-objectives-beyond-lesson": {
    description: "Controles de segurança, recuperação e proteção de dados pessoais.",
    language: "pt",
    lessons: [
      {
        canDo: "Distinguir confirmar uma identidade de permitir uma ação no aplicativo",
        screens: [
          {
            text: "Quando Tainá digita a senha, o sistema confere se ela é mesmo a dona da conta que diz ser. Só ela deveria saber aquela senha. Essa conferência da identidade se chama **autenticação**.",
            title: "Provar quem você é",
          },
          {
            text: "A cada pedido, o sistema consulta as regras do momento: Tainá pode aprovar pagamentos? Agora, não. Essa consulta é a **autorização**. Estar conectada só mostra quem ela é e não guarda uma permissão retirada.",
            title: "Conferir o que você pode fazer",
          },
          {
            text: "Na empresa de Tainá, só gestores podem aprovar pagamentos. Saber quem fez o pedido não basta: o sistema precisa impedir a operação de quem não é gestor. Fazer valer essa regra é o **controle de acesso**.",
            title: "Barrar quem não pode",
          },
          {
            text: "Imagine que o botão _Aprovar_ some da tela de quem não é gestor. Mesmo assim, alguém pode mandar o pedido direto ao servidor, o computador da empresa que executa as operações. Por isso a permissão precisa ser conferida no servidor, não só na tela.",
            title: "Esconder o botão não protege",
          },
          {
            text: "A loja virtual de uma farmácia deixa qualquer pessoa ver produtos e preços sem login. Ninguém é identificado, e está tudo certo, porque a regra da loja libera essa consulta. Falta de autenticação não torna um acesso indevido quando a regra libera esse acesso para todos.",
            title: "Acesso livre também é regra",
          },
          {
            text: "Davi trabalha no estoque e não pode aprovar compras. Se o sistema pede a senha dele outra vez antes da aprovação, só confirma de novo que é Davi. A permissão continua faltando, então a compra deve ser negada.",
            title: "Senha de novo não dá permissão",
          },
        ],
        summary: [
          "A autenticação confere se a pessoa é mesmo quem diz ser, por exemplo pela senha.",
          "A autorização consulta, a cada pedido, as regras do momento para saber se aquela conta pode fazer a ação.",
          "O controle de acesso faz valer as regras, impedindo a operação de quem não tem permissão.",
          "A permissão precisa ser conferida no servidor, porque esconder um botão na tela não impede que o pedido chegue até ele.",
          "Uma regra pode liberar acesso sem login, e pedir a senha de novo só confirma a identidade, sem dar uma permissão que falta.",
        ],
        title: "Autenticação e autorização em aplicações",
      },
    ],
    objectives: [
      "Relacionar ameaças a controles de segurança",
      "Distinguir mecanismos de proteção e recuperação",
      "Identificar cuidados com dados pessoais",
    ],
    title: "Controles de segurança e privacidade",
  },
  "pt-spring-security-access": {
    description:
      "Autenticação e autorização em aplicações Spring Security com foco em permissões proporcionais.",
    language: "pt",
    lessons: [
      {
        canDo: "Determinar qual conjunto de filtros será aplicado a uma requisição",
        screens: [
          {
            text: "Antes de chegar ao controlador, o pedido a `/exportacao` pode ser examinado por um código que fica no meio do caminho. Se esse código recusar o pedido, a exportação nem chega a executar. Esse código é chamado de **filtro**.",
            title: "Um exame antes do controlador",
          },
          {
            text: "O Spring Security testa os conjuntos de filtros na ordem configurada e aplica só o primeiro que corresponde ao pedido. Em `/exportacao`, vence o prioritário, mesmo que o outro seja mais restritivo. As proteções não se somam. Cada conjunto desses é uma **cadeia de filtros**.",
            title: "Só a primeira cadeia vale",
          },
          {
            text: "O contêiner Servlet recebe o pedido, mas só conhece os filtros registrados nele. Já a segurança do Spring vive em beans. Por isso um filtro do contêiner encaminha o pedido ao bean `springSecurityFilterChain`. Esse filtro é o **DelegatingFilterProxy**.",
            title: "A ponte até o Spring",
          },
          {
            text: "Quando o pedido a `/exportacao` chega ao bean `springSecurityFilterChain`, quem decide qual cadeia aplicar é o objeto por trás desse bean. Ele escolhe no máximo uma cadeia. Esse componente é o **FilterChainProxy**.",
            title: "Quem escolhe a cadeia",
          },
          {
            text: "Cada cadeia tem um critério, que diz a quais pedidos ela se aplica, e uma lista ordenada de filtros. Para o pedido a `/exportacao`, o FilterChainProxy testa os critérios na ordem das cadeias. No código, cada cadeia é um bean do tipo **SecurityFilterChain**.",
            title: "Critério mais lista de filtros",
          },
          {
            text: "Chega o pedido `GET /estoque`. A API tem três cadeias, nesta ordem:\n\n| Ordem | Cadeia | Corresponde |\n|---:|---|---|\n| 1 | A | Não |\n| 2 | B | Sim |\n| 3 | C | Sim |\n\nQual cadeia trata o pedido? O FilterChainProxy começa pela primeira cadeia. O critério de A não corresponde a `GET /estoque`, então ele passa para a próxima. Como B corresponde, ela é selecionada e a busca termina ali. C nem chega a ser testada. O fato de ela também corresponder não muda nada, porque a escolha já foi feita. Somente a cadeia B trata o pedido. Os filtros de C não executam em `GET /estoque`.",
            title: "Selecionando a cadeia",
          },
          {
            text: "Imagine um pedido a `/status` que nenhum critério alcança. O FilterChainProxy não encontra cadeia e deixa o pedido seguir, sem passar pelos filtros dessas cadeias. A falta de correspondência não gera recusa automática.",
            title: "Quando nenhuma corresponde",
          },
        ],
        summary: [
          "Um filtro examina o pedido antes do controlador e pode recusá-lo antes que o código da rota execute.",
          "O Spring Security testa as cadeias de filtros na ordem configurada e aplica só a primeira que corresponde, sem somar proteções.",
          "O DelegatingFilterProxy é um filtro do contêiner Servlet que encaminha o pedido ao bean `springSecurityFilterChain`.",
          "O FilterChainProxy testa, na ordem, o critério de cada SecurityFilterChain, que reúne um critério e uma lista ordenada de filtros.",
          "Quando nenhuma cadeia corresponde, o pedido segue sem passar pelos filtros dessas cadeias, sem recusa automática.",
        ],
        title: "Seleção de cadeias de filtros no Spring Security",
      },
      {
        canDo: "Distinguir confirmar uma identidade de permitir uma ação no aplicativo",
        screens: [
          {
            text: "Quando Tainá digita a senha, o sistema confere se ela é mesmo a dona da conta que diz ser. Só ela deveria saber aquela senha. Essa conferência da identidade se chama **autenticação**.",
            title: "Provar quem você é",
          },
          {
            text: "A cada pedido, o sistema consulta as regras do momento: Tainá pode aprovar pagamentos? Agora, não. Essa consulta é a **autorização**. Estar conectada só mostra quem ela é e não guarda uma permissão retirada.",
            title: "Conferir o que você pode fazer",
          },
          {
            text: "Na empresa de Tainá, só gestores podem aprovar pagamentos. Saber quem fez o pedido não basta: o sistema precisa impedir a operação de quem não é gestor. Fazer valer essa regra é o **controle de acesso**.",
            title: "Barrar quem não pode",
          },
          {
            text: "Imagine que o botão _Aprovar_ some da tela de quem não é gestor. Mesmo assim, alguém pode mandar o pedido direto ao servidor, o computador da empresa que executa as operações. Por isso a permissão precisa ser conferida no servidor, não só na tela.",
            title: "Esconder o botão não protege",
          },
          {
            text: "A loja virtual de uma farmácia deixa qualquer pessoa ver produtos e preços sem login. Ninguém é identificado, e está tudo certo, porque a regra da loja libera essa consulta. Falta de autenticação não torna um acesso indevido quando a regra libera esse acesso para todos.",
            title: "Acesso livre também é regra",
          },
          {
            text: "Davi trabalha no estoque e não pode aprovar compras. Se o sistema pede a senha dele outra vez antes da aprovação, só confirma de novo que é Davi. A permissão continua faltando, então a compra deve ser negada.",
            title: "Senha de novo não dá permissão",
          },
        ],
        summary: [
          "A autenticação confere se a pessoa é mesmo quem diz ser, por exemplo pela senha.",
          "A autorização consulta, a cada pedido, as regras do momento para saber se aquela conta pode fazer a ação.",
          "O controle de acesso faz valer as regras, impedindo a operação de quem não tem permissão.",
          "A permissão precisa ser conferida no servidor, porque esconder um botão na tela não impede que o pedido chegue até ele.",
          "Uma regra pode liberar acesso sem login, e pedir a senha de novo só confirma a identidade, sem dar uma permissão que falta.",
        ],
        title: "Autenticação e autorização em aplicações",
      },
      {
        canDo: "Determinar se uma configuração permite um pedido à API",
        screens: [
          {
            text: 'Um endereço de prédio vale para todas as salas dentro dele. Do mesmo jeito, `requestMatchers("/documentos/**")` corresponde a `/documentos` e a todo caminho abaixo dele, como `/documentos/folha`. Esse `**` forma um **padrão** que alcança qualquer nível abaixo.',
            title: "Um padrão, vários endereços",
          },
          {
            text: "Na cadeia de filtros escolhida para o pedido, o Spring confere as regras de cima para baixo e para na primeira que corresponde ao pedido. Como `/documentos/**` vem antes e já alcança `/documentos/folha`, é ela que decide. Isso é a **primeira correspondência**: ser mais específica não dá prioridade à regra de baixo.",
            title: "Quem chega primeiro decide",
          },
          {
            text: '`permitAll()` autoriza o pedido sem exigir que ninguém se identifique. Assim, `requestMatchers("/documentos/**").permitAll()` libera toda essa família de endereços nesta etapa de autorização, até para quem nunca fez login.',
            title: "Liberar sem pedir login",
          },
          {
            text: '`authenticated()` exige uma conta que já provou quem é, mas não pede nenhum perfil específico. Só que `requestMatchers("/documentos/folha").authenticated()` só protege a folha se for a primeira regra que corresponde ao pedido.',
            title: "Exigir uma conta autenticada",
          },
          {
            text: 'No bloco de regras `authorizeHttpRequests`, a ordem é esta:\n\n```java\n.requestMatchers("/documentos/**")\n  .permitAll()\n.requestMatchers("/documentos/folha")\n  .authenticated()\n```\n\nUm pedido sem login chega a `/documentos/folha`. Ele é autorizado? Compare cada regra com o caminho. O padrão `/documentos/**` alcança `/documentos/folha`, e a segunda regra nomeia esse caminho. As duas correspondem. Pela ordem, a primeira que corresponde é a de `/documentos/**`. É ela que decide, e a segunda nem chega a ser avaliada. Essa regra usa `permitAll()`, que autoriza sem exigir login. Então o pedido anônimo passa nesta etapa. O pedido é autorizado. A exigência de `authenticated()` para a folha fica sem efeito, porque uma regra mais ampla, posta antes, já decidiu.',
            title: "Quem decide o pedido à folha",
          },
          {
            text: 'Todo pedido tem um **método HTTP**: GET para consultar, POST para enviar dados. `requestMatchers(HttpMethod.GET, "/boletins").permitAll()` só corresponde a um GET. Um POST para `/boletins` não é alcançado por ela e segue para a próxima regra.',
            title: "O método também conta",
          },
          {
            text: 'Sem indicar método, `requestMatchers("/boletins").permitAll()` alcança qualquer um, e um POST também é autorizado nessa etapa. Mas autorizar não garante que o pedido rode. A proteção contra **CSRF**, que barra envios forjados a partir de outro site, ainda pode recusá-lo.',
            title: "Sem método, vale para todos",
          },
          {
            text: "Por fim, `.anyRequest().denyAll()` recusa todo pedido que nenhuma regra anterior alcançou. Uma conta autenticada que pede `/interno` é recusada se nenhuma regra antes cobrir esse endereço. Mas essa **negação final** não desfaz uma liberação que uma regra anterior já decidiu.",
            title: "A recusa do que sobrou",
          },
        ],
        summary: [
          "O padrão `/documentos/**` corresponde a `/documentos` e a todos os caminhos abaixo dele, como `/documentos/folha`.",
          "O Spring confere as regras de cima para baixo e vale só a primeira que corresponde ao pedido, mesmo que uma regra posterior seja mais específica.",
          "`permitAll()` autoriza o pedido sem exigir login, e `authenticated()` exige uma conta autenticada, sem pedir perfil específico.",
          "Uma regra com `HttpMethod.GET` só alcança pedidos GET, e uma regra sem método alcança todos, embora a proteção contra CSRF ainda possa recusar o pedido.",
          "`anyRequest().denyAll()` recusa, até para contas autenticadas, os pedidos que nenhuma regra anterior alcançou, sem desfazer liberações já decididas.",
        ],
        title: "Autorização de requisições no Spring",
      },
      {
        canDo: "Identificar o nome que uma regra exige da conta",
        screens: [
          {
            text: "No escritório, _gerente_ diz qual é a função de alguém, mas não lista cada tarefa que essa pessoa pode fazer. No sistema é parecido: ADMIN diz que função a conta tem. Isso se chama **papel**, ou _role_. O nome do papel, sozinho, não descreve cada operação permitida.",
            title: "Uma função, não uma lista",
          },
          {
            text: "A conta de Thaís traz o nome `ROLE_ADMIN`, que representa o papel. A regra procura `fatura:aprovar`, que representa uma permissão. Esses nomes concedidos à conta se chamam **authorities**. O Spring só compara nomes, e ter o primeiro não dá o segundo.",
            title: "O Spring compara nomes",
          },
          {
            text: "A regra `hasAuthority('fatura:aprovar')` procura esse nome exato na lista da conta. Se a conta tiver `FATURA:APROVAR`, a regra nega, porque maiúsculas e minúsculas contam na comparação.",
            title: "Nome exato, letra por letra",
          },
          {
            text: "A regra `hasRole('ADMIN')` não procura `ADMIN`. Por padrão, ela junta `ROLE_` ao nome e procura `ROLE_ADMIN`. Esse `ROLE_` se chama **prefixo** do papel. Uma conta com a authority `ADMIN`, sem o prefixo, não passa nessa regra.",
            title: "hasRole acrescenta ROLE",
          },
          {
            text: "A conta de Murilo tem as authorities `GESTOR` e `pedido:ler`. Com o prefixo padrão, a expressão `hasRole('GESTOR')` é verdadeira para ele?\n\nPrimeiro, lemos o argumento: o nome do papel pedido é `GESTOR`. Começamos pelo argumento de `hasRole`, que é o nome do papel: `GESTOR`. Com o prefixo padrão, o Spring junta `ROLE_` a esse nome para formar o nome que vai procurar. Agora ele procura esse nome na lista de Murilo. Nem `GESTOR` nem `pedido:ler` é igual a `ROLE_GESTOR`. Como o nome procurado não está na lista, a expressão dá falso. A expressão é falsa e o pedido é negado. Murilo tem `GESTOR`, mas a regra exige `ROLE_GESTOR`.",
            title: "Conferindo um hasRole",
          },
          {
            text: "Numa expressão escrita como texto, `hasRole('ROLE_EDITOR')` procura `ROLE_EDITOR`, igual a `hasRole('EDITOR')`, porque o Spring só põe o prefixo quando ele falta. Já o método Java `.hasRole(\"ROLE_EDITOR\")` das regras de requisição é recusado com erro ao configurar a aplicação.",
            title: "O prefixo não é dobrado",
          },
        ],
        summary: [
          "Um papel, como ADMIN, diz qual função a conta tem, mas não descreve sozinho cada operação permitida.",
          "O Spring compara os nomes concedidos à conta, as authorities, que podem representar papéis, como `ROLE_ADMIN`, ou permissões, como `fatura:aprovar`, e ter um não dá o outro.",
          "A regra `hasAuthority` procura o nome exato na lista da conta, e maiúsculas e minúsculas contam na comparação.",
          "Por padrão, `hasRole('ADMIN')` junta o prefixo `ROLE_` ao nome e procura `ROLE_ADMIN`, então a authority `ADMIN` não basta.",
          "Numa expressão escrita como texto, `hasRole('ROLE_EDITOR')` procura `ROLE_EDITOR` sem dobrar o prefixo, mas o método Java `.hasRole` das regras de requisição recusa esse nome com erro.",
        ],
        title: "Roles e authorities no Spring Security",
      },
      {
        canDo: "Avaliar se uma chamada pode executar uma operação protegida",
        screens: [
          {
            text: "No serviço de Cauê, `pagar()` atende a um controlador da API e também a uma rotina agendada. Uma regra só na rota protege apenas a entrada pela API. Se a permissão é conferida no próprio método, a operação fica protegida nos dois caminhos. Isso se chama **segurança de métodos**.",
            title: "Proteger a operação, não a rota",
          },
          {
            text: "A regra sobre `pagar()` é uma anotação: ela só diz o que conferir. Quem confere é a infraestrutura que `@EnableMethodSecurity`, ou uma configuração equivalente, instala. Sem ela, a chamada entra direto no método, e o login na rota não diz se a conta tem `PAGAR`. Essa foi a falha do serviço de Cauê.",
            title: "Anotação sem ativação não barra",
          },
          {
            text: "Com `@PreAuthorize(\"hasAuthority('PAGAR')\")` sobre `pagar()`, o Spring avalia a condição antes de o método começar. Se a conta não tem a authority `PAGAR`, o corpo nem chega a executar. Essa anotação já vem ligada por padrão com `@EnableMethodSecurity`.",
            title: "Conferir antes de executar",
          },
          {
            text: "Com a segurança de métodos ativa, uma chamada externa chega a `cancelar()`, anotado com `@PreAuthorize(\"hasAuthority('CANCELAR')\")`. A conta tem só a authority `CONSULTAR`. O corpo executa? Primeiro, confira a ativação. A configuração tem `@EnableMethodSecurity`, que já liga `@PreAuthorize`, então a regra será avaliada. Agora avalie a condição: procure o nome exato `CANCELAR` entre as authorities da conta. Ela só tem `CONSULTAR`, então `hasAuthority('CANCELAR')` dá falso. Como a condição é falsa e a verificação vem antes da execução, o Spring nega a chamada sem entrar no corpo. Acesso negado: nenhuma linha do corpo de `cancelar()` executa para essa conta.",
            title: "Uma chamada a cancelar()",
          },
          {
            text: '`@Secured("ROLE_GESTOR")` exige a authority `ROLE_GESTOR`, com esse nome exato. Mas essa família vem desligada no padrão: precisa de `@EnableMethodSecurity(securedEnabled = true)`. Com apenas `@EnableMethodSecurity`, sem esse atributo, ela é ignorada.',
            title: "@Secured precisa ser ligada",
          },
          {
            text: '`@RolesAllowed("GESTOR")`, do pacote `jakarta.annotation.security`, acrescenta o prefixo padrão e exige o papel `ROLE_GESTOR`. Ela também vem desligada: só funciona com `@EnableMethodSecurity(jsr250Enabled = true)`.',
            title: "@RolesAllowed e seu prefixo",
          },
          {
            text: "Em `RelatorioService`, a classe tem `@PreAuthorize(\"hasAuthority('ADMIN')\")`, que vale para os métodos sem regra própria. Mas `consultar()` tem `@PreAuthorize(\"hasAuthority('CONSULTAR')\")`, que substitui a da classe. Então ele exige só `CONSULTAR`, e não as duas permissões.",
            title: "A regra do método prevalece",
          },
          {
            text: "Em `PedidoService`, `aprovar()` tem `@PreAuthorize`, mas `public void listar()` não tem regra, nem na classe. Ativar `@EnableMethodSecurity` não cria uma recusa geral: `listar()` executa sem verificação por anotação. As regras das rotas continuam valendo à parte.",
            title: "Ativar não é recusar tudo",
          },
        ],
        summary: [
          "A segurança de métodos confere a permissão no próprio método, protegendo a operação nas chamadas externas que chegam ao bean, como as de um controlador ou de uma rotina agendada.",
          "Uma anotação de regra só é conferida quando a configuração tem `@EnableMethodSecurity` ou equivalente; sem isso, a chamada entra direto no método.",
          "`@PreAuthorize` avalia a condição antes da execução e vem ligada por padrão, enquanto `@Secured` exige `securedEnabled = true` e `@RolesAllowed` exige `jsr250Enabled = true`.",
          "Uma `@PreAuthorize` no método substitui a da classe, e as duas regras não se somam.",
          "Ativar `@EnableMethodSecurity` não cria uma recusa geral, então um método sem regra aplicável executa sem verificação por anotação.",
        ],
        title: "Autorização prévia em métodos no Spring",
      },
      {
        canDo: "Corrigir permissões sem bloquear o trabalho necessário",
        screens: [
          {
            text: "Danilo precisa ver o saldo para trabalhar, mas não precisa alterá-lo. Então a conta dele deve manter a consulta e perder o ajuste. Dar a cada conta tudo o que a tarefa exige, e nada além disso, se chama **princípio do menor privilégio**.",
            title: "Só o que o trabalho exige",
          },
          {
            text: "A nova regra ainda vale para todos os métodos e caminhos de `/estoque/**`. Como Danilo tem o papel, o ajuste dele continua autorizado. `hasRole` escolhe quem entra no módulo, mas o problema é o que ele faz lá dentro.",
            title: "Restringir quem não basta",
          },
          {
            text: "Em vez de liberar o módulo inteiro, dê uma permissão para cada tarefa. Lembre que uma authority nomeia uma permissão concreta. Consultar o saldo exige `estoque:ler`, e registrar ajuste exige `estoque:ajustar`. Danilo fica na função Consulta.\n\n| Função | Consultar saldo | Registrar ajuste |\n|---|---|---|\n| Consulta | permitir | negar |\n| Operação | permitir | permitir |",
            title: "Uma permissão por tarefa",
          },
          {
            text: 'A regra `.requestMatchers("/estoque/**").authenticated()` libera tudo para qualquer conta logada. A conta de consulta tem só `estoque:ler`, e a de operação tem também `estoque:ajustar`. Como reescrever a regra? Primeiro, libere a consulta: só GET em `/estoque/saldo`, e só para quem tem `estoque:ler`.\n\n```java\n.requestMatchers(HttpMethod.GET,\n    "/estoque/saldo")\n  .hasAuthority("estoque:ler")\n``` Depois, libere o ajuste: só POST em `/estoque/ajustes`, exigindo `estoque:ajustar`.\n\n```java\n.requestMatchers(HttpMethod.POST,\n    "/estoque/ajustes")\n  .hasAuthority("estoque:ajustar")\n``` Por fim, feche com uma recusa para todo o resto. As demais partes da configuração, como o login, continuam iguais.\n\n```java\n.anyRequest().denyAll()\n``` A conta de consulta lê o saldo e tem o ajuste recusado. A de operação faz as duas coisas. Qualquer outro pedido é negado.',
            title: "Trocando a regra ampla",
          },
          {
            text: "Surgiu a rota `GET /estoque/exportacao`. Uma rota nova não herda acesso só por estar no mesmo módulo, então ela não entra na regra de `estoque:ler`. Enquanto ninguém justificar essa concessão, o `.anyRequest().denyAll()` do fim a recusa.",
            title: "Rota nova, concessão nova",
          },
        ],
        summary: [
          "O princípio do menor privilégio dá a cada conta tudo o que sua tarefa exige, e nada além disso.",
          "Trocar `authenticated()` por `hasRole` numa regra de `/estoque/**` ainda libera todos os métodos e caminhos do módulo para quem tem o papel.",
          "Cada tarefa ganha sua regra com método, caminho e authority, como GET `/estoque/saldo` com `estoque:ler` e POST `/estoque/ajustes` com `estoque:ajustar`.",
          "Uma rota nova, como `GET /estoque/exportacao`, não herda acesso do módulo e fica recusada pelo `.anyRequest().denyAll()` até receber uma concessão justificada.",
        ],
        title: "Privilégio mínimo em configurações Spring",
      },
      {
        canDo: "Tomar decisões com as habilidades deste capítulo",
        screens: [],
        summary: [
          "O filtro que cria a autenticação deve executar depois da preparação do SecurityContext e antes da decisão de autorização.",
          "Uma identidade autenticada só pode executar uma operação quando suas authorities atendem à permissão exigida.",
          "A primeira regra de autorização correspondente à requisição decide o acesso.",
        ],
        title: "Desafio: Controle de acesso com Spring Security",
      },
    ],
    objectives: [
      "Interpretar autenticação e filtros do Spring Security",
      "Avaliar autorização por requisição e por método",
      "Identificar e corrigir permissões excessivas",
    ],
    title: "Controle de acesso com Spring Security",
  },
  "pt-text-inference": {
    description:
      "Leitura de textos informativos e argumentativos com atenção ao que está explícito e ao que se pode inferir.",
    language: "pt",
    lessons: [
      {
        canDo: "Conferir se uma alternativa amplia ou limita o texto",
        screens: [
          {
            text: "O comunicado diz que a economia de papel é um dos benefícios. Ele confirma esse ganho, mas não fecha a porta para outros, porque citar uma vantagem não é dizer que ela é a única. O quanto uma afirmação inclui ou exclui é o seu **alcance**.",
            title: "Citar um ganho não exclui outros",
          },
          {
            text: "Se todos os pareceres foram revisados, então alguns também foram. _Alguns_ só afirma que existem casos e não diz nada sobre os demais. A alternativa contradiria o relatório só se dissesse _alguns, mas não todos_.",
            title: "_Alguns_ não exclui o resto",
          },
          {
            text: "No resumo de Priscila, _um dos benefícios_ virou _o único ganho_. O comunicado deixava outros ganhos possíveis, e o resumo os eliminou. Isso se chama **restrição indevida**: a alternativa exclui o que o texto deixou aberto.",
            title: "Quando a alternativa fecha portas",
          },
          {
            text: "Um relatório diz: _Nas unidades avaliadas, houve melhora_. Isso vale para as unidades avaliadas; das outras, o texto não fala. Concluir _Todas as unidades melhoraram_ é uma **generalização**: estender a conclusão além do grupo ou do período descrito.",
            title: "Indo além do grupo descrito",
          },
          {
            text: "_A mudança pode reduzir despesas_ apresenta uma possibilidade. Já _A mudança reduzirá despesas_ anuncia o resultado como certo, e o texto não garantiu isso. Essa troca é um **aumento indevido de certeza**.",
            title: "De possibilidade a certeza",
          },
          {
            text: "Texto: _A digitalização poderá agilizar consultas em parte dos setores_. Alternativa: _A digitalização agilizará consultas em todos os setores_. A alternativa é fiel? Primeiro, compare o grupo. O texto fala de parte dos setores, e a alternativa passa para todos. Isso é uma generalização. Depois, compare a certeza. _Poderá agilizar_ é uma possibilidade, mas _agilizará_ apresenta o resultado como certo. A certeza aumentou. Uma alternativa que amplia o grupo e também a certeza do texto comete duas distorções ao mesmo tempo. A alternativa não é fiel, porque amplia o grupo e a certeza do texto.",
            title: "Grupo e certeza",
          },
          {
            text: "O regulamento diz: _Somente servidores credenciados podem acessar o arquivo_. A alternativa _O acesso é exclusivo de servidores credenciados_ também é absoluta, mas é fiel, porque repete a mesma limitação. Uma palavra forte só erra quando vai além do texto.",
            title: "Palavra forte também pode ser fiel",
          },
        ],
        summary: [
          "O alcance de uma afirmação é o quanto ela inclui ou exclui, e citar um benefício não diz que ele é o único.",
          "Há restrição indevida quando a alternativa exclui o que o texto deixou aberto, como transformar um dos benefícios no único.",
          "Há generalização quando a alternativa estende a conclusão além do grupo ou do período que o texto descreve.",
          "Há aumento indevido de certeza quando uma possibilidade do texto, como _pode reduzir_, vira um resultado certo, como _reduzirá_.",
          "Uma palavra absoluta só torna a alternativa errada quando ela vai além do que o texto diz, e não quando repete a mesma limitação.",
        ],
        title: "Distorções em alternativas: generalização e restrição",
      },
    ],
    objectives: [
      "Identificar ideias centrais e informações explícitas",
      "Inferir sentidos e reconhecer pressupostos",
      "Avaliar interpretações à luz do texto",
    ],
    title: "Leitura e inferência textual",
  },
} satisfies Record<string, MindMapChapter>;
