import type { Language } from "./service"

// Prepared translations let the demo run without a room or provider keys.
function sermon(title: string, lines: Record<Language, string>[]) {
  return {
    title,
    captions: lines.map((words, i) => ({ ...words, sequence: i + 1 })),
  }
}

export const storm = sermon("Faith in the Middle of the Storm", [
  {
    en: "Good morning, church. God bless you all.",
    fr: "Bonjour, chers frères et sœurs. Que Dieu vous bénisse tous.",
    es: "Buenos días, iglesia. Que Dios los bendiga a todos.",
  },
  {
    en: "I thank God for the opportunity to stand before you today and share His Word.",
    fr: "Je remercie Dieu de me donner l’occasion de me tenir devant vous aujourd’hui pour partager sa Parole.",
    es: "Doy gracias a Dios por la oportunidad de estar hoy ante ustedes y compartir su Palabra.",
  },
  {
    en: "Our message this morning is titled, Faith in the Middle of the Storm.",
    fr: "Notre message de ce matin s’intitule « La foi au cœur de la tempête ».",
    es: "El mensaje de esta mañana se titula «Fe en medio de la tormenta».",
  },
  {
    en: "Please open your Bibles to the Gospel of Mark, chapter four, verses thirty-five to forty-one.",
    fr: "Ouvrez vos Bibles à l’Évangile selon Marc, chapitre quatre, versets trente-cinq à quarante et un.",
    es: "Por favor, abran sus Biblias en el Evangelio de Marcos, capítulo cuatro, versículos treinta y cinco al cuarenta y uno.",
  },
  {
    en: "In this passage, Jesus and His disciples were crossing the Sea of Galilee when a great storm arose.",
    fr: "Dans ce passage, Jésus et ses disciples traversaient la mer de Galilée lorsqu’une grande tempête s’éleva.",
    es: "En este pasaje, Jesús y sus discípulos cruzaban el mar de Galilea cuando se desató una gran tormenta.",
  },
  {
    en: "The wind was strong, the waves were rising, and water began to enter their boat.",
    fr: "Le vent soufflait fort, les vagues se soulevaient et l’eau commençait à entrer dans leur barque.",
    es: "El viento soplaba con fuerza, las olas se levantaban y el agua empezó a entrar en la barca.",
  },
  {
    en: "The disciples were afraid. They believed they were going to die. Yet Jesus was sleeping peacefully in the boat.",
    fr: "Les disciples avaient peur. Ils croyaient qu’ils allaient mourir. Pourtant, Jésus dormait paisiblement dans la barque.",
    es: "Los discípulos tenían miedo. Creían que iban a morir. Sin embargo, Jesús dormía tranquilamente en la barca.",
  },
  {
    en: "They woke Him and asked whether He cared that they were about to perish.",
    fr: "Ils le réveillèrent et lui demandèrent si cela lui était égal qu’ils soient sur le point de périr.",
    es: "Lo despertaron y le preguntaron si no le importaba que estuvieran a punto de perecer.",
  },
  {
    en: "Jesus stood up, rebuked the wind, and said to the sea, “Peace, be still.”",
    fr: "Jésus se leva, menaça le vent et dit à la mer « Silence ! Tais-toi ! »",
    es: "Jesús se levantó, reprendió al viento y le dijo al mar «¡Calla, enmudece!».",
  },
  {
    en: "And immediately, the wind ceased, and there was a great calm.",
    fr: "Aussitôt, le vent cessa et un grand calme se fit.",
    es: "Y de inmediato cesó el viento y se hizo una gran calma.",
  },
  {
    en: "Church, sometimes our lives look exactly like that boat.",
    fr: "Frères et sœurs, il arrive que nos vies ressemblent exactement à cette barque.",
    es: "Iglesia, a veces nuestras vidas se parecen mucho a esa barca.",
  },
  {
    en: "Some of us are facing financial difficulties. Some are struggling with sickness.",
    fr: "Certains d’entre nous traversent des difficultés financières. D’autres luttent contre la maladie.",
    es: "Algunos de nosotros enfrentamos dificultades económicas. Otros luchan contra la enfermedad.",
  },
  {
    en: "Others are praying for their children, their marriages, their businesses, or their future.",
    fr: "D’autres encore prient pour leurs enfants, leur mariage, leur entreprise ou leur avenir.",
    es: "Otros oran por sus hijos, por sus matrimonios, por sus negocios o por su futuro.",
  },
  {
    en: "Perhaps you have been praying for six months, one year, or even five years, and you are wondering whether God has heard your prayers.",
    fr: "Peut-être priez-vous depuis six mois, un an ou même cinq ans, et vous vous demandez si Dieu a entendu vos prières.",
    es: "Quizás llevan seis meses, un año o incluso cinco años orando y se preguntan si Dios ha escuchado sus oraciones.",
  },
  {
    en: "I want to encourage you this morning. God has not forgotten you. He has not abandoned you.",
    fr: "Je veux vous encourager ce matin. Dieu ne vous a pas oubliés. Il ne vous a pas abandonnés.",
    es: "Quiero animarlos esta mañana. Dios no los ha olvidado. No los ha abandonado.",
  },
  {
    en: "The presence of a storm does not mean the absence of God.",
    fr: "La présence d’une tempête ne signifie pas l’absence de Dieu.",
    es: "La presencia de una tormenta no significa la ausencia de Dios.",
  },
  {
    en: "Remember Joseph, who was sold into slavery by his brothers.",
    fr: "Souvenez-vous de Joseph, que ses frères ont vendu comme esclave.",
    es: "Recuerden a José, a quien sus hermanos vendieron como esclavo.",
  },
  {
    en: "Remember David, who faced Goliath. Remember Daniel, who was thrown into the lions’ den.",
    fr: "Souvenez-vous de David, qui a affronté Goliath. Souvenez-vous de Daniel, qui a été jeté dans la fosse aux lions.",
    es: "Recuerden a David, que se enfrentó a Goliat. Recuerden a Daniel, que fue arrojado al foso de los leones.",
  },
  {
    en: "Each of these men faced difficult circumstances, yet God remained faithful.",
    fr: "Chacun de ces hommes a traversé des circonstances difficiles, et pourtant Dieu est resté fidèle.",
    es: "Cada uno de estos hombres enfrentó circunstancias difíciles y, aun así, Dios permaneció fiel.",
  },
  {
    en: "Faith does not mean that we will never experience difficulties.",
    fr: "La foi ne signifie pas que nous ne connaîtrons jamais de difficultés.",
    es: "Tener fe no significa que nunca pasaremos por dificultades.",
  },
  {
    en: "Faith means that we continue to trust God even when we do not understand what is happening.",
    fr: "Avoir la foi, c’est continuer à faire confiance à Dieu même lorsque nous ne comprenons pas ce qui se passe.",
    es: "Tener fe significa seguir confiando en Dios incluso cuando no entendemos lo que está pasando.",
  },
  {
    en: "Before we close, I want you to remember three things.",
    fr: "Avant de conclure, je voudrais que vous reteniez trois choses.",
    es: "Antes de terminar, quiero que recuerden tres cosas.",
  },
  {
    en: "First, God is with you. Second, God hears your prayers.",
    fr: "Premièrement, Dieu est avec vous. Deuxièmement, Dieu entend vos prières.",
    es: "Primero, Dios está con ustedes. Segundo, Dios escucha sus oraciones.",
  },
  {
    en: "Third, God is able to give you peace even in the middle of your storm.",
    fr: "Troisièmement, Dieu peut vous donner la paix même au cœur de votre tempête.",
    es: "Tercero, Dios puede darles paz incluso en medio de su tormenta.",
  },
  {
    en: "Let us pray. Heavenly Father, strengthen our faith.",
    fr: "Prions. Père céleste, fortifie notre foi.",
    es: "Oremos. Padre celestial, fortalece nuestra fe.",
  },
  {
    en: "Give us courage when we are afraid, hope when we are discouraged, and peace when our hearts are troubled.",
    fr: "Donne-nous du courage quand nous avons peur, de l’espoir quand nous sommes découragés et la paix quand nos cœurs sont troublés.",
    es: "Danos valor cuando tengamos miedo, esperanza cuando estemos desanimados y paz cuando nuestros corazones estén angustiados.",
  },
  {
    en: "Help us to trust You in every season of our lives.",
    fr: "Aide-nous à te faire confiance à chaque étape de notre vie.",
    es: "Ayúdanos a confiar en ti en cada etapa de nuestra vida.",
  },
  {
    en: "In the mighty name of Jesus Christ, we pray. Amen. And amen.",
    fr: "Nous te prions au nom puissant de Jésus-Christ. Amen et amen.",
    es: "Oramos en el poderoso nombre de Jesucristo. Amén y amén.",
  },
])

export const neighbor = sermon("Love your neighbor", [
  {
    en: "Good morning, friends. Today, let’s talk about what it means to love our neighbor.",
    fr: "Bonjour, mes amis. Aujourd’hui, parlons de ce que signifie aimer son prochain.",
    es: "Buenos días, amigos. Hoy, hablemos de lo que significa amar al prójimo.",
  },
  {
    en: "In the story of the Good Samaritan, a man lies wounded on the side of the road.",
    fr: "Dans la parabole du bon Samaritain, un homme est étendu, blessé, au bord du chemin.",
    es: "En la parábola del buen samaritano, un hombre yace herido a la orilla del camino.",
  },
  {
    en: "Two travelers see him and keep walking. A third traveler stops.",
    fr: "Deux voyageurs le voient et poursuivent leur chemin. Un troisième s’arrête.",
    es: "Dos viajeros lo ven y siguen de largo. Un tercer viajero se detiene.",
  },
  {
    en: "He kneels in the dust, tends to the man’s wounds and takes him somewhere safe.",
    fr: "Il s’agenouille dans la poussière, soigne ses blessures et le conduit en lieu sûr.",
    es: "Se arrodilla en el polvo, le cura las heridas y lo lleva a un lugar seguro.",
  },
  {
    en: "Sometimes love begins with something as simple as stopping.",
    fr: "Parfois, l’amour commence par un geste aussi simple que celui de s’arrêter.",
    es: "A veces, el amor comienza con algo tan sencillo como detenerse.",
  },
  {
    en: "Who might need us to slow down and listen this week?",
    fr: "Qui pourrait avoir besoin que nous prenions le temps de l’écouter cette semaine ?",
    es: "¿Quién podría necesitar que nos tomemos el tiempo de escucharle esta semana?",
  },
  {
    en: "May God give us eyes to see that person and the courage to draw near. Amen.",
    fr: "Que Dieu nous donne des yeux pour voir cette personne et le courage de nous en approcher. Amen.",
    es: "Que Dios nos dé ojos para ver a esa persona y el valor de acercarnos. Amén.",
  },
])
