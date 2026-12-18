apps =  {
    name: 'main',
    type: 'menu',
    items: [
    {
      name: 'אנגלית',
      type: 'menu',
      items: [
        {
          name: 'ציורים',
          type: 'menu',
          items: [
            {icon: 'format_shapes', name:'צבעים', type: 'app', appType: 'mcq', listName: 'COLORS', questionIndex: 'english_name', resultIndex: 'emoji' },
            {icon: 'format_shapes', name:'חיות - אייקון', type: 'app', appType: 'mcq', listName: 'ANIMALS', questionIndex: 'english_name', resultIndex: 'emoji'},
          ]
        },
        {icon: 'format_shapes', name:'פעולות', type: 'app', appType: 'mcq', listName: 'VERBS', questionIndex: 'english_name', resultIndex: 'verb_hebrew'},
        {icon: 'format_shapes', name:'רגשות', type: 'app', appType: 'mcq', listName: 'FEELING', questionIndex: 'english_name', resultIndex: 'emoji'},
        {icon: 'format_shapes', name:'רגשות', type: 'app', appType: 'mcq', listName: 'FEELING', questionIndex: 'name', resultIndex: 'hebrew_english_name'},
        {
          name: 'מילות שאלה',
          type: 'menu',
          items: [
            {icon: 'format_shapes', name:'בחירה מרובה', type: 'app', appType: 'mcq', listName: 'QUESTION', questionIndex: 'english_name', resultIndex: 'question_word_hebrew' },
            {icon: 'sports_esports', name:'מטווח בלונים', type: 'app', appType: 'balloon_shooter', listName: 'QUESTION', questionIndex: 'english_name', resultIndex: 'question_word_hebrew', setItems: 3, title: 'פגע בבלון עם התשובה הנכונה'},
            {icon: 'directions_run', name:'הרפתקת ריצה', type: 'app', appType: 'platformer', listName: 'QUESTION', questionIndex: 'english_name', resultIndex: 'question_word_hebrew', setItems: 6, title: 'רוץ וקפוץ אל הבלוק עם התשובה הנכונה'},
            {icon: 'sports_esports', name:'מבוך האוצר', type: 'app', appType: 'treasure_maze', listName: 'QUESTION', questionIndex: 'english_name', resultIndex: 'question_word_hebrew', setItems: 6, title: 'בחר את הדלת הנכונה'},
            {icon: 'timeline', name:'חבר במילים', type: 'app', appType: 'word_link', listName: 'QUESTION', questionIndex: 'english_name', resultIndex: 'question_word_hebrew', setItems: 6, title: 'מתחו קו מהמילה הנופלת אל בת הזוג שלה'},
            {icon: 'sports_kabaddi', name:'דו-קרב', type: 'app', appType: 'duel_shooter', listName: 'QUESTION', questionIndex: 'english_name', resultIndex: 'question_word_hebrew', setItems: 3, title: 'ענה נכון, מלא את המחסנית ונצח בדו-קרב!'},
            {icon: 'auto_fix_high', name:'דו-קרב הקוסמים', type: 'app', appType: 'wizard_duel', listName: 'QUESTION', questionIndex: 'english_name', resultIndex: 'question_word_hebrew', setItems: 3, title: 'ענה נכון והטל כדורי אש על המפלצת!'},
            {icon: 'map', name:'מבוך הקלף', type: 'app', appType: 'scribble_dungeon', listName: 'QUESTION', questionIndex: 'english_name', resultIndex: 'question_word_hebrew', setItems: 6, title: 'בחרו את הדלת הנכונה וציירו את המבוך'},
            {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', appType: 'strike_ops', listName: 'QUESTION', questionIndex: 'english_name', resultIndex: 'question_word_hebrew', setItems: 3, title: 'פגעו בחייל עם התשובה הנכונה'},
            {icon: 'flag', name:'מבצע כיבוש', type: 'app', appType: 'capture_point', listName: 'QUESTION', questionIndex: 'english_name', resultIndex: 'question_word_hebrew', setItems: 3, title: 'החזירו את האור לאי המעופף!'},
            {icon: 'castle', name:'המצור על הממלכה', type: 'app', appType: 'kingdom_siege', hidden: true, listName: 'QUESTION', questionIndex: 'english_name', resultIndex: 'question_word_hebrew', setItems: 3, title: 'כבשו את הדגלים והגנו על הממלכה!'},
          ]
        },
        {icon: 'format_shapes', name:'שם לאות', type: 'app', appType: 'mcq', listName: 'ABC', questionIndex: 'hebrewTransliteration', resultIndex: 'englishLowerCase' },
        {icon: 'format_shapes', name:'אות לשם', type: 'app', appType: 'mcq', listName: 'ABC', questionIndex: 'englishLowerCase', resultIndex: 'hebrewTransliteration' },
        {icon: 'volume_up', name:'שמע לאות גדולה', type: 'app', appType: 'mcq', listName: 'ABC', questionIndex: 'audio', resultIndex: 'englishUpperCase' },
        {icon: 'volume_up', name:'שמע לאות קטנה', type: 'app', appType: 'mcq', listName: 'ABC', questionIndex: 'audio', resultIndex: 'englishLowerCase' },
        {icon: 'format_size', name:'אות קטנה לגדולה', type: 'app', appType: 'mcq', listName: 'ABC', questionIndex: 'englishLowerCase', resultIndex: 'englishUpperCase' },
        {icon: 'format_size', name:'אות גדולה לקטנה', type: 'app', appType: 'mcq', listName: 'ABC', questionIndex: 'englishUpperCase', resultIndex: 'englishUpperCase' },
        {icon: 'format_shapes', name:'חיות', type: 'app', appType: 'mcq', listName: 'ANIMALS', questionIndex: 'english_name', resultIndex: 'hebrew'},
        {icon: 'timeline', name:'חבר במילים - חיות', type: 'app', appType: 'word_link', listName: 'ANIMALS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 4, title: 'מתחו קו מהמילה הנופלת אל בת הזוג שלה'},
        {icon: 'format_shapes', name:'חלקי גוף', type: 'app', appType: 'mcq', listName: 'BODY_PARTS', questionIndex: 'english_name', resultIndex: 'hebrew'},
        {icon: 'format_shapes', name:'מספרים', type: 'app', appType: 'mcq', listName: 'NUMBERS', questionIndex: 'english_name', resultIndex: 'hebrew'},
        {icon: 'format_shapes', name:'צורות', type: 'app', appType: 'mcq', listName: 'SHAPES', questionIndex: 'english_name', resultIndex: 'hebrew'},
        {icon: 'format_shapes', name:'ימי השבוע', type: 'app', appType: 'mcq', listName: 'DAYS_OF_WEEK', questionIndex: 'english_name', resultIndex: 'hebrew'},
        {icon: 'format_shapes', name:'פירות וירקות', type: 'app', appType: 'mcq', listName: 'FRUITS_AND_VEGETABLES', questionIndex: 'english_name', resultIndex: 'hebrew'},
        {icon: 'format_shapes', name:'הכתבת חיות', type: 'app', appType: 'spell', listName: 'ANIMALS', questionIndex: 'english_name', setItems: 3},
        {icon: 'format_shapes', name:'אות חוזרת', type: 'app', appType: 'common', listName: 'ABC', a: 'englishUpperCase', b:'englishLowerCase', setItems: 10},
        {icon: 'format_shapes', name:'אותיות מבלבלות', type: 'app', appType: 'mcq', listName: 'CONFUSING_LETTERS', questionIndex: 'letter', resultIndex:'confusingLetter', setItems: 5},
        {icon: 'format_shapes', name:'אותיות מבלבלות משמיעה', type: 'app', appType: 'mcq', listName: 'CONFUSING_LETTERS', questionIndex: 'audio', resultIndex:'confusingLetter', setItems: 5},
        {icon: 'format_shapes', name:'משפחה', type: 'app', appType: 'mcq', listName: 'FAMILY', questionIndex: 'english_name', resultIndex:'hebrew', setItems: 3},
        {icon: 'format_shapes', name:'מזג אוויר', type: 'app', appType: 'mcq', listName: 'WEATHER', questionIndex: 'english_name', resultIndex:'hebrew', setItems: 3},
        {icon: 'format_shapes', name:'מילות יחס', type: 'app', appType: 'mcq', listName: 'PREPOSITIONS', questionIndex: 'english_name', resultIndex:'hebrew', setItems: 3},
        {icon: 'format_shapes', name:'מילים חדשות', type: 'app', appType: 'mcq', listName: 'COLUMN_WORDS', questionIndex: 'english_name', resultIndex:'hebrew', setItems: 10},
        {icon: 'record_voice_over', name: 'אמור את שם האות', type: 'app', appType: 's2t', listName: 'ABC', questionIndex: 'englishUpperCase', resultIndex: 'englishUpperCase', setItems: 5, title: 'אמור בקול את שם האות'},
        {
          name: 'אוצר מילים לפי נושאים',
          type: 'menu',
          items: [
            {icon: 'format_shapes', name:'אוכל', type: 'app', appType: 'mcq', listName: 'ENGLISH_VOCAB_FOOD', questionIndex: 'english_name', resultIndex: 'hebrew'},
            {icon: 'format_shapes', name:'אנשים ומשפחה', type: 'app', appType: 'mcq', listName: 'ENGLISH_VOCAB_PEOPLE_AND_FAMILY', questionIndex: 'english_name', resultIndex: 'hebrew'},
            {icon: 'format_shapes', name:'חפצים ומקומות', type: 'app', appType: 'mcq', listName: 'ENGLISH_VOCAB_OBJECTS_AND_PLACES', questionIndex: 'english_name', resultIndex: 'hebrew'},
            {icon: 'format_shapes', name:'ימים ומילות זמן', type: 'app', appType: 'mcq', listName: 'ENGLISH_VOCAB_DAYS_AND_TIMEWORDS', questionIndex: 'english_name', resultIndex: 'hebrew'},
            {icon: 'format_shapes', name:'מספרים', type: 'app', appType: 'mcq', listName: 'ENGLISH_VOCAB_NUMBERS', questionIndex: 'english_name', resultIndex: 'hebrew'},
            {icon: 'format_shapes', name:'רגשות וצרכים', type: 'app', appType: 'mcq', listName: 'ENGLISH_VOCAB_FEELINGS_AND_NEEDS', questionIndex: 'english_name', resultIndex: 'hebrew'},
            {icon: 'format_shapes', name:'מושגי זמן כלליים', type: 'app', appType: 'mcq', listName: 'ENGLISH_VOCAB_TIME_GENERAL', questionIndex: 'english_name', resultIndex: 'hebrew'},
            {icon: 'format_shapes', name:'פעולות יומיות', type: 'app', appType: 'mcq', listName: 'ENGLISH_VOCAB_DAILY_ACTIONS', questionIndex: 'english_name', resultIndex: 'hebrew'},
            {icon: 'format_shapes', name:'חלקי גוף', type: 'app', appType: 'mcq', listName: 'ENGLISH_VOCAB_BODY_PARTS', questionIndex: 'english_name', resultIndex: 'hebrew'},
            {icon: 'format_shapes', name:'שונות', type: 'app', appType: 'mcq', listName: 'ENGLISH_VOCAB_MISC', questionIndex: 'english_name', resultIndex: 'hebrew'},
            {icon: 'format_shapes', name:'הכל', type: 'app', appType: 'mcq', listName: 'ENGLISH_VOCAB_ALL', questionIndex: 'english_name', resultIndex: 'hebrew'},
          ]
        },


         {
      name: 'שירים',
      type: 'menu',
      items: [
        {icon: 'format_shapes', name:'חמש ברווזים', type: 'app', appType: 'mcq', listName: 'FIVE_LITTLE_DUCKS', questionIndex: 'english_name', resultIndex:'name', setItems: 3},
        {icon: 'format_shapes', name:'לדוד משה', type: 'app', appType: 'mcq', listName: 'OLD_MACDONALD', questionIndex: 'english_name', resultIndex:'name', setItems: 3},
        {icon: 'format_shapes', name:'חמש קופים קפצו על המיטה', type: 'app', appType: 'mcq', listName: 'FIVE_LITTLE_MONKEYS', questionIndex: 'english_name', resultIndex:'name', setItems: 3},
        {icon: 'format_shapes', name:'קפיצה', type: 'app', appType: 'mcq', listName: 'JUMP', questionIndex: 'english_name', resultIndex:'name', setItems: 3},
        {icon: 'format_shapes', name:'הנסיך', type: 'app', appType: 'mcq', listName: 'PRINCE', questionIndex: 'english_name', resultIndex:'name', setItems: 3},
        {
          name: 'גברים',
          type: 'menu',
          items: [
            {icon: 'format_shapes', name:'הכל', type: 'app', appType: 'mcq', listName: 'MAN', questionIndex: 'english_name', resultIndex:'name', setItems: 5},
            {icon: 'format_shapes', name:'בית 1', type: 'app', appType: 'mcq', listName: 'MAN_1', questionIndex: 'english_name', resultIndex:'name', setItems: 5},
            {icon: 'format_shapes', name:'בית 2', type: 'app', appType: 'mcq', listName: 'MAN_2', questionIndex: 'english_name', resultIndex:'name', setItems: 5},
            {icon: 'format_shapes', name:'בית 3', type: 'app', appType: 'mcq', listName: 'MAN_3', questionIndex: 'english_name', resultIndex:'name', setItems: 5},
            {icon: 'format_shapes', name:'בית 4', type: 'app', appType: 'mcq', listName: 'MAN_5', questionIndex: 'english_name', resultIndex:'name', setItems: 5},
            {icon: 'format_shapes', name:'פזמון', type: 'app', appType: 'mcq', listName: 'MAN_4', questionIndex: 'english_name', resultIndex:'name', setItems: 5},
          ]
        },
        {icon: 'format_shapes', name:'החופש הגדול', type: 'app', appType: 'mcq', listName: 'SUMMER_VACATION', questionIndex: 'english_name', resultIndex:'hebrew_english_name', setItems: 3},
        {icon: 'format_shapes', name:'שלג', type: 'app', appType: 'mcq', listName: 'SNOW', questionIndex: 'english_name', resultIndex:'name', setItems: 3},
       ]
      },
        {
          name: 'מילים לחזרה למבחן',
          type: 'menu',
          items: [
            {
              name: 'אנגלית לעברית',
              type: 'menu',
              items: [
                {icon: 'format_shapes', name:'בגדים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_CLOTHING', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'אוכל ושתייה', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_FOOD_AND_DRINK', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'פעולות וביטויים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_ACTIONS_AND_PHRASES', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'מספרים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_NUMBERS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'תיאורים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_DESCRIPTIONS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'מקומות וחדרים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_PLACES_AND_ROOMS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'שונות', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_MISC', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'הכל', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_ALL', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 10},
              ]
            },
            {
              name: 'עברית לאנגלית',
              type: 'menu',
              items: [
                {icon: 'format_shapes', name:'בגדים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_CLOTHING', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'אוכל ושתייה', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_FOOD_AND_DRINK', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'פעולות וביטויים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_ACTIONS_AND_PHRASES', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'מספרים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_NUMBERS', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'תיאורים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_DESCRIPTIONS', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'מקומות וחדרים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_PLACES_AND_ROOMS', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'שונות', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_MISC', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'הכל', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_28_ALL', questionIndex: 'hebrew', resultIndex: 'english', setItems: 10},
              ]
            },
          ]
        },
        {
          name: 'מבחן חדש',
          type: 'menu',
          items: [
            {
              name: 'אנגלית לעברית',
              type: 'menu',
              items: [
                {icon: 'format_shapes', name:'זמן ותזכורות', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_TIME_AND_REMINDERS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'בריאות וכושר', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_HEALTH_AND_FITNESS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'חלקי גוף', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_BODY_PARTS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'ספורט ותחרות', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_SPORTS_AND_COMPETITION', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'אוכל', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_FOOD', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'סדר ותיאורים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_ORDER_AND_DESCRIPTIONS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'פעולות ואנשים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_VERBS_AND_PEOPLE', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                {icon: 'format_shapes', name:'הכל', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_ALL', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 10},
              ]
            },
            {
              name: 'עברית לאנגלית',
              type: 'menu',
              items: [
                {icon: 'format_shapes', name:'זמן ותזכורות', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_TIME_AND_REMINDERS', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'בריאות וכושר', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_HEALTH_AND_FITNESS', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'חלקי גוף', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_BODY_PARTS', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'ספורט ותחרות', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_SPORTS_AND_COMPETITION', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'אוכל', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_FOOD', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'סדר ותיאורים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_ORDER_AND_DESCRIPTIONS', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'פעולות ואנשים', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_VERBS_AND_PEOPLE', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                {icon: 'format_shapes', name:'הכל', type: 'app', appType: 'mcq', listName: 'ENGLISH_0_29_ALL', questionIndex: 'hebrew', resultIndex: 'english', setItems: 10},
              ]
            },
            
         {
          name: 'דקדוק - to be',
          type: 'menu',
          items: [
            {icon: 'format_shapes', name:'to be – הווה', type: 'app', appType: 'mcq', listName: 'ENGLISH_TO_BE_PRESENT', questionIndex: 'question', resultIndex: 'answer', setItems: 5},
            {icon: 'format_shapes', name:'to be – שלילה', type: 'app', appType: 'mcq', listName: 'ENGLISH_TO_BE_NEGATIVE', questionIndex: 'question', resultIndex: 'answer', setItems: 5},
            {icon: 'format_shapes', name:'Find and match', type: 'app', appType: 'mcq', listName: 'ENGLISH_TO_BE_MATCH', questionIndex: 'question', resultIndex: 'answer', setItems: 5},
            {icon: 'format_shapes', name:'Choose: am / is / are', type: 'app', appType: 'mcq', listName: 'ENGLISH_TO_BE_CHOOSE', questionIndex: 'question', resultIndex: 'answer', setItems: 5},
            {icon: 'format_shapes', name:'Complete', type: 'app', appType: 'mcq', listName: 'ENGLISH_TO_BE_COMPLETE', questionIndex: 'question', resultIndex: 'answer', setItems: 5},
          ]
        },

          ]
        },
        {
          name: 'משחק חדש',
          type: 'menu',
          items: [
            {
              name: 'אנגלית לעברית',
              type: 'menu',
              items: [
                {icon: 'format_shapes', name:'כל המילים', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_GAME_VOCAB', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 10},
              ]
            },
            {
              name: 'עברית לאנגלית',
              type: 'menu',
              items: [
                {icon: 'format_shapes', name:'כל המילים', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_GAME_VOCAB', questionIndex: 'hebrew', resultIndex: 'english', setItems: 10},
              ]
            },
            {
              name: 'נושאים נוספים',
              type: 'menu',
              items: [
                {icon: 'record_voice_over', name:'הגייה', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_GAME_PRONUNCIATION', questionIndex: 'question', resultIndex: 'answer', setItems: 5},
                {icon: 'rule', name:'דקדוק', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_GAME_GRAMMAR', questionIndex: 'question', resultIndex: 'answer', setItems: 4},
              ]
            },
          ]
        },
        {
              name: 'פרק 4',
              type: 'menu',
              items: [
                {
                  name: 'אנגלית לעברית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes', name:'אומנות, מוזיקה ופנאי', type: 'app', appType: 'mcq', listName: 'ENGLISH_CHAPTER4_ART_MUSIC_AND_LEISURE', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                    {icon: 'format_shapes', name:'פעלים ופעולות', type: 'app', appType: 'mcq', listName: 'ENGLISH_CHAPTER4_VERBS_AND_ACTIONS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                    {icon: 'format_shapes', name:'זמן ותדירות', type: 'app', appType: 'mcq', listName: 'ENGLISH_CHAPTER4_TIME_AND_FREQUENCY', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                    {icon: 'format_shapes', name:'מילים נוספות ומיקום', type: 'app', appType: 'mcq', listName: 'ENGLISH_CHAPTER4_OTHER_AND_LOCATION', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                    {icon: 'format_shapes', name:'הכל', type: 'app', appType: 'mcq', listName: 'ENGLISH_CHAPTER4_ALL', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 10},
                    {icon: 'security', name:'הגנת הידע', type: 'app', appType: 'knowledge_defense', listName: 'ENGLISH_CHAPTER4_ALL', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 10, title: 'בנו מערך הגנה והצילו את הממלכה'},
                  ]
                },
                {
                  name: 'עברית לאנגלית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes', name:'אומנות, מוזיקה ופנאי', type: 'app', appType: 'mcq', listName: 'ENGLISH_CHAPTER4_ART_MUSIC_AND_LEISURE', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                    {icon: 'format_shapes', name:'פעלים ופעולות', type: 'app', appType: 'mcq', listName: 'ENGLISH_CHAPTER4_VERBS_AND_ACTIONS', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                    {icon: 'format_shapes', name:'זמן ותדירות', type: 'app', appType: 'mcq', listName: 'ENGLISH_CHAPTER4_TIME_AND_FREQUENCY', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                    {icon: 'format_shapes', name:'מילים נוספות ומיקום', type: 'app', appType: 'mcq', listName: 'ENGLISH_CHAPTER4_OTHER_AND_LOCATION', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                    {icon: 'format_shapes', name:'הכל', type: 'app', appType: 'mcq', listName: 'ENGLISH_CHAPTER4_ALL', questionIndex: 'hebrew', resultIndex: 'english', setItems: 10},
                  ]
                },
              ]
            },
        {
              name: 'משחק חדש - Chapter 4',
              type: 'menu',
              items: [
                {
                  name: 'אנגלית לעברית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes', name:'מילים כלליות', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_CHAPTER4_GENERAL_WORDS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                    {icon: 'format_shapes', name:'אנשים ופעולות', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_CHAPTER4_PEOPLE_AND_ACTIONS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                    {icon: 'format_shapes', name:'עונות ומזג אוויר', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_CHAPTER4_SEASONS_AND_WEATHER', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                    {icon: 'format_shapes', name:'משפטי מזג אוויר', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_CHAPTER4_WEATHER_SENTENCES', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3},
                    {icon: 'format_shapes', name:'הכל', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_CHAPTER4_ALL', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 10},
                    {icon: 'sports_esports', name:'מטווח בלונים', type: 'app', appType: 'balloon_shooter', listName: 'ENGLISH_NEW_CHAPTER4_ALL', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 10, title: 'פגע בבלון עם התשובה הנכונה'},
                  ]
                },
                {
                  name: 'עברית לאנגלית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes', name:'מילים כלליות', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_CHAPTER4_GENERAL_WORDS', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                    {icon: 'format_shapes', name:'אנשים ופעולות', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_CHAPTER4_PEOPLE_AND_ACTIONS', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                    {icon: 'format_shapes', name:'עונות ומזג אוויר', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_CHAPTER4_SEASONS_AND_WEATHER', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                    {icon: 'format_shapes', name:'משפטי מזג אוויר', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_CHAPTER4_WEATHER_SENTENCES', questionIndex: 'hebrew', resultIndex: 'english', setItems: 3},
                    {icon: 'format_shapes', name:'הכל', type: 'app', appType: 'mcq', listName: 'ENGLISH_NEW_CHAPTER4_ALL', questionIndex: 'hebrew', resultIndex: 'english', setItems: 10},
                    {icon: 'sports_esports', name:'מטווח בלונים', type: 'app', appType: 'balloon_shooter', listName: 'ENGLISH_NEW_CHAPTER4_ALL', questionIndex: 'hebrew', resultIndex: 'english', setItems: 10, title: 'פגע בבלון עם התשובה הנכונה'},
                  ]
                },
              ]
            },
        {
              name: 'פרק 5',
              type: 'menu',
              items: [
                {
                  name: 'אנגלית לעברית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes', name:'כל המילים', type: 'app', appType: 'mcq', listName: 'ENGLISH_CHAPTER5_ALL', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 10},
                    {icon: 'sports_esports', name:'מטווח בלונים', type: 'app', appType: 'balloon_shooter', listName: 'ENGLISH_CHAPTER5_ALL', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 10, title: 'פגע בבלון עם התשובה הנכונה'},
                  ]
                },
                {
                  name: 'עברית לאנגלית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes', name:'כל המילים', type: 'app', appType: 'mcq', listName: 'ENGLISH_CHAPTER5_ALL', questionIndex: 'hebrew', resultIndex: 'english', setItems: 10},
                    {icon: 'sports_esports', name:'מטווח בלונים', type: 'app', appType: 'balloon_shooter', listName: 'ENGLISH_CHAPTER5_ALL', questionIndex: 'hebrew', resultIndex: 'english', setItems: 10, title: 'פגע בבלון עם התשובה הנכונה'},
                  ]
                },
              ]
            },
        {icon: 'sports_esports', name:'מטווח בלונים - חיות', type: 'app', appType: 'balloon_shooter', listName: 'ANIMALS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3, title: 'פגע בבלון עם התשובה הנכונה'},
        {icon: 'directions_run', name:'הרפתקת ריצה - חיות', type: 'app', appType: 'platformer', listName: 'ANIMALS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3, title: 'רוץ וקפוץ אל הבלוק עם התשובה הנכונה'},
        {icon: 'directions_run', name:'הרפתקת ריצה - מילים חדשות', type: 'app', appType: 'platformer', listName: 'COLUMN_WORDS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 5, title: 'רוץ וקפוץ אל הבלוק עם התשובה הנכונה'},
        {icon: 'sports_esports', name:'מבוך האוצר - חיות', type: 'app', appType: 'treasure_maze', listName: 'ANIMALS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3, title: 'בחר את הדלת הנכונה'},
        {icon: 'sports_esports', name:'מבוך האוצר - מילים חדשות', type: 'app', appType: 'treasure_maze', listName: 'COLUMN_WORDS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 5, title: 'בחר את הדלת הנכונה'},
        {icon: 'sports_kabaddi', name:'דו-קרב - חיות', type: 'app', appType: 'duel_shooter', listName: 'ANIMALS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3, title: 'ענה נכון, מלא את המחסנית ונצח בדו-קרב!'},
        {icon: 'sports_kabaddi', name:'דו-קרב - מילים חדשות', type: 'app', appType: 'duel_shooter', listName: 'COLUMN_WORDS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 5, title: 'ענה נכון, מלא את המחסנית ונצח בדו-קרב!'},
        {icon: 'auto_fix_high', name:'דו-קרב הקוסמים - חיות', type: 'app', appType: 'wizard_duel', listName: 'ANIMALS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3, title: 'ענה נכון והטל כדורי אש על המפלצת!'},
        {icon: 'auto_fix_high', name:'דו-קרב הקוסמים - מילים חדשות', type: 'app', appType: 'wizard_duel', listName: 'COLUMN_WORDS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 5, title: 'ענה נכון והטל כדורי אש על המפלצת!'},
        {icon: 'auto_fix_high', name:'דו-קרב הקוסמים - מילים לכיתה ו\'', type: 'app', appType: 'wizard_duel', listName: 'GRADE6_WORDS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 8, title: 'ענה נכון והטל כדורי אש על המפלצת!'},
        {
          name: 'מילות מפתח בפייתון',
          type: 'menu',
          items: [
            {icon: 'format_shapes', name:'בחירה מרובה', type:'app', appType:'mcq', listName:'PYTHON_KEYWORDS', questionIndex:'keyword', resultIndex:'hebrew'},
            {icon: 'sports_esports', name:'מטווח בלונים', type:'app', appType:'balloon_shooter', listName:'PYTHON_KEYWORDS', questionIndex:'keyword', resultIndex:'hebrew', setItems:3, title:'פגע בפירוש הנכון'},
            {icon: 'directions_run', name:'הרפתקת ריצה', type:'app', appType:'platformer', listName:'PYTHON_KEYWORDS', questionIndex:'keyword', resultIndex:'hebrew', setItems:6, title:'רוץ אל הפירוש הנכון'},
            {icon: 'sports_esports', name:'מבוך האוצר', type:'app', appType:'treasure_maze', listName:'PYTHON_KEYWORDS', questionIndex:'keyword', resultIndex:'hebrew', setItems:6, title:'בחר את הדלת הנכונה'},
            {icon: 'timeline', name:'חבר במילים', type:'app', appType:'word_link', listName:'PYTHON_KEYWORDS', questionIndex:'keyword', resultIndex:'hebrew', setItems:6, title:'חבר בין מילת המפתח לפירוש שלה'},
            {icon: 'sports_kabaddi', name:'דו-קרב', type:'app', appType:'duel_shooter', listName:'PYTHON_KEYWORDS', questionIndex:'keyword', resultIndex:'hebrew', setItems:3, title:'ענה נכון ונצח בדו-קרב!'},
            {icon: 'auto_fix_high', name:'דו-קרב הקוסמים', type:'app', appType:'wizard_duel', listName:'PYTHON_KEYWORDS', questionIndex:'keyword', resultIndex:'hebrew', setItems:3, title:'ענה נכון והטל קסמים!'},
            {icon: 'water_drop', name:'מסע המים', type: 'app', appType: 'water_pipeline', listName: 'PYTHON_KEYWORDS', questionIndex: 'keyword', resultIndex: 'hebrew', setItems: 3, title: 'פתחו את החסימות והחזירו את המים!'},
            {icon: 'map', name:'מבוך הקלף', type: 'app', appType: 'scribble_dungeon', listName: 'PYTHON_KEYWORDS', questionIndex: 'keyword', resultIndex: 'hebrew', setItems: 6, title: 'בחרו את הדלת הנכונה וציירו את המבוך'},
          ]
        },
        {icon: 'map', name:'מבוך הקלף - חיות', type: 'app', appType: 'scribble_dungeon', listName: 'ANIMALS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 3, title: 'בחרו את הדלת הנכונה וציירו את המבוך'},
        {icon: 'map', name:'מבוך הקלף - מילים חדשות', type: 'app', appType: 'scribble_dungeon', listName: 'COLUMN_WORDS', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 5, title: 'בחרו את הדלת הנכונה וציירו את המבוך'},
        {
              name: '5_1 (התקדמות משותפת)',
              type: 'menu',
              // Shared-progress group (groups.js, group "ch51"): all the games
              // below learn the SAME word list (5_1) under one shared knowledge
              // key — pick any game, and progress carries across all of them.
              // This is the READING half: the English word is shown beside its
              // speaker button. The שמיעה submenu is a different group with a
              // different key, because hearing a word is not the same skill.
              // Keep the game order in sync with SHARED_GROUPS.ch51.games (the
              // grp-ch51-<n> index is the game's identity — append new games only).
              items: [
                {icon: 'format_shapes',  name:'בחירה מרובה',  type: 'app', link: '/play/mcq/grp-ch51-0'},
                {icon: 'sports_esports', name:'מטווח בלונים', type: 'app', link: '/play/balloon_shooter/grp-ch51-1'},
                {icon: 'timeline',       name:'חבר במילים',   type: 'app', link: '/play/word_link/grp-ch51-2'},
                {icon: 'map',            name:'מבוך הקלף',    type: 'app', link: '/play/scribble_dungeon/grp-ch51-3'},
                {icon: 'security',       name:'הגנת הידע',    type: 'app', link: '/play/knowledge_defense/grp-ch51-4'},
                {icon: 'back_hand',      name:'זירת הגבישים', type: 'app', link: '/play/crystal_arena/grp-ch51-5'},
                {icon: 'holiday_village', name:'Hexkeep · הכפר החי', type: 'app', link: '/play/hexkeep/grp-ch51-6'},
                {icon: 'precision_manufacturing', name:'מפעל תנופה', type: 'app', link: '/play/momentum_factory/grp-ch51-7'},
                // The village the other way round: the Hebrew word is asked and
                // the English one is the answer. Its own group (ch51h), so this
                // ladder is climbed apart from the games above it. It sits in a
                // submenu of its own because the portal names a topic by the
                // menu holding it — sharing this menu would offer the parent
                // two rows reading "5_1 (התקדמות משותפת)" with no way to tell
                // the directions apart.
                {
                  name: 'עברית לאנגלית',
                  type: 'menu',
                  items: [
                    {icon: 'holiday_village', name:'Hexkeep · הכפר החי', type: 'app', link: '/play/hexkeep/grp-ch51h-0'},
                  ]
                },
                // Appended after the reverse submenu so that submenu keeps its id
                // (0_48_8); the link order still matches SHARED_GROUPS.ch51.games.
                {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-ch51-8'},
              ]
            },
        {
              name: '5_1 שמיעה (התקדמות משותפת)',
              type: 'menu',
              // Shared-progress group "ch51s": the same six games over the same
              // word list, but the question is only ever heard. Its own knowledge
              // key, so this ladder is climbed independently of the reading one.
              // IMPORTANT: menu item ids are position-based (route_index), so
              // inserting a new item in the middle shifts the id — and therefore
              // the saved progress — of every item after it. Only ever append at
              // the end of the אנגלית menu, below this item.
              items: [
                {icon: 'hearing',        name:'בחירה מרובה',  type: 'app', link: '/play/mcq/grp-ch51s-0'},
                {icon: 'sports_esports', name:'מטווח בלונים', type: 'app', link: '/play/balloon_shooter/grp-ch51s-1'},
                {icon: 'timeline',       name:'חבר במילים',   type: 'app', link: '/play/word_link/grp-ch51s-2'},
                {icon: 'map',            name:'מבוך הקלף',    type: 'app', link: '/play/scribble_dungeon/grp-ch51s-3'},
                {icon: 'security',       name:'הגנת הידע',    type: 'app', link: '/play/knowledge_defense/grp-ch51s-4'},
                {icon: 'back_hand',      name:'זירת הגבישים', type: 'app', link: '/play/crystal_arena/grp-ch51s-5'},
                {icon: 'holiday_village', name:'Hexkeep · הכפר החי', type: 'app', link: '/play/hexkeep/grp-ch51s-6'},
                {icon: 'precision_manufacturing', name:'מפעל תנופה', type: 'app', link: '/play/momentum_factory/grp-ch51s-7'},
                {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-ch51s-8'},
              ]
            },
        {
          name: 'old',
          type: 'menu',
          // The Ministry of Education grade-6 (elementary) word list, DATA lists
          // GRADE6_MOE_1..5. Every leaf submenu is ONE shared-progress group
          // (groups.js): its games all learn the same part in the same direction
          // under a single knowledge key, so progress carries between them.
          // Keep each list in sync with GRADE6_MOE_GAMES — a game's index is its
          // id (grp-g6p<part><dir>-<n>), so only ever append at the end.
          items: [
            {
              name: 'חלק 1',
              type: 'menu',
              items: [
                {
                  name: 'אנגלית לעברית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes',   name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-g6p1e-0'},
                    {icon: 'sports_esports',  name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-g6p1e-1'},
                    {icon: 'timeline',        name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-g6p1e-2'},
                    {icon: 'sports_esports',  name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-g6p1e-3'},
                    {icon: 'directions_run',  name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-g6p1e-4'},
                    {icon: 'map',             name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-g6p1e-5'},
                    {icon: 'security',        name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-g6p1e-6'},
                    {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-g6p1e-7'},
                  ]
                },
                {
                  name: 'עברית לאנגלית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes',   name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-g6p1h-0'},
                    {icon: 'sports_esports',  name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-g6p1h-1'},
                    {icon: 'timeline',        name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-g6p1h-2'},
                    {icon: 'sports_esports',  name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-g6p1h-3'},
                    {icon: 'directions_run',  name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-g6p1h-4'},
                    {icon: 'map',             name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-g6p1h-5'},
                    {icon: 'security',        name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-g6p1h-6'},
                    {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-g6p1h-7'},
                  ]
                },
              ]
            },
            {
              name: 'חלק 2',
              type: 'menu',
              items: [
                {
                  name: 'אנגלית לעברית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes',   name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-g6p2e-0'},
                    {icon: 'sports_esports',  name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-g6p2e-1'},
                    {icon: 'timeline',        name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-g6p2e-2'},
                    {icon: 'sports_esports',  name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-g6p2e-3'},
                    {icon: 'directions_run',  name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-g6p2e-4'},
                    {icon: 'map',             name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-g6p2e-5'},
                    {icon: 'security',        name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-g6p2e-6'},
                    {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-g6p2e-7'},
                  ]
                },
                {
                  name: 'עברית לאנגלית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes',   name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-g6p2h-0'},
                    {icon: 'sports_esports',  name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-g6p2h-1'},
                    {icon: 'timeline',        name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-g6p2h-2'},
                    {icon: 'sports_esports',  name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-g6p2h-3'},
                    {icon: 'directions_run',  name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-g6p2h-4'},
                    {icon: 'map',             name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-g6p2h-5'},
                    {icon: 'security',        name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-g6p2h-6'},
                    {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-g6p2h-7'},
                  ]
                },
              ]
            },
            {
              name: 'חלק 3',
              type: 'menu',
              items: [
                {
                  name: 'אנגלית לעברית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes',   name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-g6p3e-0'},
                    {icon: 'sports_esports',  name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-g6p3e-1'},
                    {icon: 'timeline',        name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-g6p3e-2'},
                    {icon: 'sports_esports',  name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-g6p3e-3'},
                    {icon: 'directions_run',  name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-g6p3e-4'},
                    {icon: 'map',             name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-g6p3e-5'},
                    {icon: 'security',        name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-g6p3e-6'},
                    {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-g6p3e-7'},
                  ]
                },
                {
                  name: 'עברית לאנגלית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes',   name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-g6p3h-0'},
                    {icon: 'sports_esports',  name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-g6p3h-1'},
                    {icon: 'timeline',        name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-g6p3h-2'},
                    {icon: 'sports_esports',  name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-g6p3h-3'},
                    {icon: 'directions_run',  name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-g6p3h-4'},
                    {icon: 'map',             name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-g6p3h-5'},
                    {icon: 'security',        name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-g6p3h-6'},
                    {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-g6p3h-7'},
                  ]
                },
              ]
            },
            {
              name: 'חלק 4',
              type: 'menu',
              items: [
                {
                  name: 'אנגלית לעברית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes',   name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-g6p4e-0'},
                    {icon: 'sports_esports',  name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-g6p4e-1'},
                    {icon: 'timeline',        name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-g6p4e-2'},
                    {icon: 'sports_esports',  name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-g6p4e-3'},
                    {icon: 'directions_run',  name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-g6p4e-4'},
                    {icon: 'map',             name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-g6p4e-5'},
                    {icon: 'security',        name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-g6p4e-6'},
                    {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-g6p4e-7'},
                  ]
                },
                {
                  name: 'עברית לאנגלית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes',   name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-g6p4h-0'},
                    {icon: 'sports_esports',  name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-g6p4h-1'},
                    {icon: 'timeline',        name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-g6p4h-2'},
                    {icon: 'sports_esports',  name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-g6p4h-3'},
                    {icon: 'directions_run',  name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-g6p4h-4'},
                    {icon: 'map',             name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-g6p4h-5'},
                    {icon: 'security',        name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-g6p4h-6'},
                    {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-g6p4h-7'},
                  ]
                },
              ]
            },
            {
              name: 'חלק 5',
              type: 'menu',
              items: [
                {
                  name: 'אנגלית לעברית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes',   name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-g6p5e-0'},
                    {icon: 'sports_esports',  name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-g6p5e-1'},
                    {icon: 'timeline',        name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-g6p5e-2'},
                    {icon: 'sports_esports',  name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-g6p5e-3'},
                    {icon: 'directions_run',  name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-g6p5e-4'},
                    {icon: 'map',             name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-g6p5e-5'},
                    {icon: 'security',        name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-g6p5e-6'},
                    {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-g6p5e-7'},
                  ]
                },
                {
                  name: 'עברית לאנגלית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes',   name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-g6p5h-0'},
                    {icon: 'sports_esports',  name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-g6p5h-1'},
                    {icon: 'timeline',        name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-g6p5h-2'},
                    {icon: 'sports_esports',  name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-g6p5h-3'},
                    {icon: 'directions_run',  name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-g6p5h-4'},
                    {icon: 'map',             name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-g6p5h-5'},
                    {icon: 'security',        name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-g6p5h-6'},
                    {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-g6p5h-7'},
                  ]
                },
              ]
            },
          ]
        },
        {
              name: '6',
              type: 'menu',
              // Chapter container for the 6.1_1 vocabulary. Keep this item in
              // its current position: menu ids are position-based.
              items: [
                {
                  name: 'פרק 1',
                  type: 'menu',
                  items: [
                    {
                      name: 'עברית לאנגלית',
                      type: 'menu',
                      items: [
                        {icon: 'format_shapes',  name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-g611h-0'},
                        {icon: 'sports_esports', name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-g611h-1'},
                        {icon: 'timeline',       name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-g611h-2'},
                        {icon: 'sports_esports', name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-g611h-3'},
                        {icon: 'directions_run', name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-g611h-4'},
                        {icon: 'sports_kabaddi', name:'דו-קרב',         type: 'app', link: '/play/duel_shooter/grp-g611h-5'},
                        {icon: 'auto_fix_high',  name:'דו-קרב הקוסמים', type: 'app', link: '/play/wizard_duel/grp-g611h-6'},
                        {icon: 'map',            name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-g611h-7'},
                        {icon: 'water_drop',     name:'מסע המים',       type: 'app', link: '/play/water_pipeline/grp-g611h-8'},
                        {icon: 'security',       name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-g611h-9'},
                        {icon: 'arrow_downward', name:'תשובות נופלות',  type: 'app', link: '/play/falling_answers/grp-g611h-10'},
                        {icon: 'back_hand',      name:'זירת הגבישים',   type: 'app', link: '/play/crystal_arena/grp-g611h-11'},
                        {icon: 'holiday_village', name:'Hexkeep · הכפר החי', type: 'app', link: '/play/hexkeep/grp-g611h-12'},
                        {icon: 'precision_manufacturing', name:'מפעל תנופה', type: 'app', link: '/play/momentum_factory/grp-g611h-13'},
                        {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-g611h-14'},
                      ]
                    },
                    {
                      name: 'אנגלית לעברית',
                      type: 'menu',
                      items: [
                        {icon: 'format_shapes',  name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-g611-0'},
                        {icon: 'sports_esports', name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-g611-1'},
                        {icon: 'timeline',       name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-g611-2'},
                        {icon: 'sports_esports', name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-g611-3'},
                        {icon: 'directions_run', name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-g611-4'},
                        {icon: 'sports_kabaddi', name:'דו-קרב',         type: 'app', link: '/play/duel_shooter/grp-g611-5'},
                        {icon: 'auto_fix_high',  name:'דו-קרב הקוסמים', type: 'app', link: '/play/wizard_duel/grp-g611-6'},
                        {icon: 'map',            name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-g611-7'},
                        {icon: 'water_drop',     name:'מסע המים',       type: 'app', link: '/play/water_pipeline/grp-g611-8'},
                        {icon: 'security',       name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-g611-9'},
                        {icon: 'arrow_downward', name:'תשובות נופלות',  type: 'app', link: '/play/falling_answers/grp-g611-10'},
                        {icon: 'back_hand',      name:'זירת הגבישים',   type: 'app', link: '/play/crystal_arena/grp-g611-11'},
                        {icon: 'holiday_village', name:'Hexkeep · הכפר החי', type: 'app', link: '/play/hexkeep/grp-g611-12'},
                        {icon: 'precision_manufacturing', name:'מפעל תנופה', type: 'app', link: '/play/momentum_factory/grp-g611-13'},
                        {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-g611-14'},
                      ]
                    },
                  ]
                },
                ...[2, 3, 4, 5].map(unit => ({
                  name: `פרק ${unit}`,
                  type: 'menu',
                  items: [
                    {name: 'עברית לאנגלית', type: 'menu', items: getSharedGroupMenuItems(`g6u${unit}h`)},
                    {name: 'אנגלית לעברית', type: 'menu', items: getSharedGroupMenuItems(`g6u${unit}`)},
                  ],
                })),
          ]
        },
        {
          name: 'E',
          type: 'menu',
          items: [
            {
              name: 'Unit 1',
              type: 'menu',
              items: [
                {
                  name: 'אנגלית לעברית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes', name:'בחירה מרובה', type: 'app', link: '/play/mcq/grp-unit1-0'},
                    {icon: 'sports_esports', name:'מטווח בלונים', type: 'app', link: '/play/balloon_shooter/grp-unit1-1'},
                    {icon: 'timeline', name:'חבר במילים', type: 'app', link: '/play/word_link/grp-unit1-2'},
                    {icon: 'sports_esports', name:'מבוך האוצר', type: 'app', link: '/play/treasure_maze/grp-unit1-3'},
                    {icon: 'security', name:'הגנת הידע', type: 'app', link: '/play/knowledge_defense/grp-unit1-4'},
                    {icon: 'back_hand', name:'זירת הגבישים', type: 'app', link: '/play/crystal_arena/grp-unit1-5'},
                    {icon: 'directions_run', name:'הרפתקת ריצה', type: 'app', link: '/play/platformer/grp-unit1-6'},
                    {icon: 'sports_kabaddi', name:'דו־קרב', type: 'app', link: '/play/duel_shooter/grp-unit1-7'},
                    {icon: 'auto_fix_high', name:'דו־קרב הקוסמים', type: 'app', link: '/play/wizard_duel/grp-unit1-8'},
                    {icon: 'water_drop', name:'מסע המים', type: 'app', link: '/play/water_pipeline/grp-unit1-9'},
                    {icon: 'arrow_downward', name:'תשובות נופלות', type: 'app', link: '/play/falling_answers/grp-unit1-10'},
                    {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-unit1-11'},
                    {icon: 'holiday_village', name:'Hexkeep · הכפר החי', type: 'app', link: '/play/hexkeep/grp-unit1-12'},
                    {icon: 'precision_manufacturing', name:'מפעל תנופה', type: 'app', link: '/play/momentum_factory/grp-unit1-13'},
                  ]
                },
                {
                  name: 'עברית לאנגלית',
                  type: 'menu',
                  items: [
                    {icon: 'format_shapes', name:'בחירה מרובה', type: 'app', link: '/play/mcq/grp-unit1h-0'},
                    {icon: 'sports_esports', name:'מטווח בלונים', type: 'app', link: '/play/balloon_shooter/grp-unit1h-1'},
                    {icon: 'timeline', name:'חבר במילים', type: 'app', link: '/play/word_link/grp-unit1h-2'},
                    {icon: 'sports_esports', name:'מבוך האוצר', type: 'app', link: '/play/treasure_maze/grp-unit1h-3'},
                    {icon: 'security', name:'הגנת הידע', type: 'app', link: '/play/knowledge_defense/grp-unit1h-4'},
                    {icon: 'back_hand', name:'זירת הגבישים', type: 'app', link: '/play/crystal_arena/grp-unit1h-5'},
                    {icon: 'directions_run', name:'הרפתקת ריצה', type: 'app', link: '/play/platformer/grp-unit1h-6'},
                    {icon: 'sports_kabaddi', name:'דו־קרב', type: 'app', link: '/play/duel_shooter/grp-unit1h-7'},
                    {icon: 'auto_fix_high', name:'דו־קרב הקוסמים', type: 'app', link: '/play/wizard_duel/grp-unit1h-8'},
                    {icon: 'water_drop', name:'מסע המים', type: 'app', link: '/play/water_pipeline/grp-unit1h-9'},
                    {icon: 'arrow_downward', name:'תשובות נופלות', type: 'app', link: '/play/falling_answers/grp-unit1h-10'},
                    {icon: 'gps_fixed', name:'כוח פריצה', type: 'app', link: '/play/strike_ops/grp-unit1h-11'},
                    {icon: 'holiday_village', name:'Hexkeep · הכפר החי', type: 'app', link: '/play/hexkeep/grp-unit1h-12'},
                    {icon: 'precision_manufacturing', name:'מפעל תנופה', type: 'app', link: '/play/momentum_factory/grp-unit1h-13'},
                  ]
                },
              ]
            },
          ]
        },
        {
          name: '5',
          type: 'menu',
          items: [
            ...[2, 3, 4].map(unit => ({
              name: String(unit),
              type: 'menu',
              items: [
                {name: 'עברית לאנגלית', type: 'menu', items: getSharedGroupMenuItems(`unit${unit}h`)},
                {name: 'אנגלית לעברית', type: 'menu', items: getSharedGroupMenuItems(`unit${unit}`)},
              ],
            })),
          ],
        },
        {icon: 'flag', name:'מבצע כיבוש - אותיות', type: 'app', appType: 'capture_point', listName: 'ABC', questionIndex: 'hebrewTransliteration', resultIndex: 'englishLowerCase', setItems: 4},
        {icon: 'castle', name:'המצור על הממלכה - אותיות', type: 'app', appType: 'kingdom_siege', hidden: true, listName: 'ABC', questionIndex: 'hebrewTransliteration', resultIndex: 'englishLowerCase', setItems: 4, title: 'כבשו את הדגלים והגנו על הממלכה!'},
      ]
    },
    {
      name: 'חשבון',
      type: 'menu',
      items: [
        {icon: 'add_circle_outline', name:'חיבור', type: 'app', appType: 'mcq', listName: 'ADDITION', questionIndex: 'question', resultIndex: 'answer', setItems: 10},
        {icon: 'remove_circle_outline', name:'חיסור', type: 'app', appType: 'mcq', listName: 'SUBTRACTION', questionIndex: 'question', resultIndex: 'answer', setItems: 10 },
        {icon: 'add_circle_outline', name:'כפל', type: 'app', appType: 'mcq', listName: 'MULTIPLICATION', questionIndex: 'question', resultIndex: 'answer', setItems: 10},
        {icon: 'remove_circle_outline', name:'חילוק', type: 'app', appType: 'mcq', listName: 'DIVISION', questionIndex: 'question', resultIndex: 'answer', setItems: 10},
        {icon: 'format_list_numbered', name:'ספירה', type: 'app', appType: 'mcq', listName: 'COUNT', questionIndex: 'question', resultIndex: 'answer'},
        {icon: 'sports_esports', name:'מטווח בלונים - חיבור', type: 'app', appType: 'balloon_shooter', listName: 'ADDITION', questionIndex: 'question', resultIndex: 'answer', setItems: 10, title: 'פגע בבלון עם התשובה הנכונה'},
        {icon: 'directions_run', name:'הרפתקת ריצה - חיבור', type: 'app', appType: 'platformer', listName: 'ADDITION', questionIndex: 'question', resultIndex: 'answer', setItems: 10, title: 'רוץ וקפוץ אל הבלוק עם התשובה הנכונה'},
        {icon: 'sports_esports', name:'מבוך האוצר - חיבור', type: 'app', appType: 'treasure_maze', listName: 'ADDITION', questionIndex: 'question', resultIndex: 'answer', setItems: 10, title: 'בחר את הדלת הנכונה'},
        {icon: 'sports_kabaddi', name:'דו-קרב - חיבור', type: 'app', appType: 'duel_shooter', listName: 'ADDITION', questionIndex: 'question', resultIndex: 'answer', setItems: 10, title: 'ענה נכון, מלא את המחסנית ונצח בדו-קרב!'},
        {icon: 'auto_fix_high', name:'דו-קרב הקוסמים - כפל', type: 'app', appType: 'wizard_duel', listName: 'MULTIPLICATION', questionIndex: 'question', resultIndex: 'answer', setItems: 10, title: 'ענה נכון והטל כדורי אש על המפלצת!'},
        {icon: 'map', name:'מבוך הקלף - כפל', type: 'app', appType: 'scribble_dungeon', listName: 'MULTIPLICATION', questionIndex: 'question', resultIndex: 'answer', setItems: 10, title: 'בחרו את הדלת הנכונה וציירו את המבוך'},
        {icon: 'flag', name:'מבצע כיבוש - כפל', type: 'app', appType: 'capture_point', listName: 'MULTIPLICATION', questionIndex: 'question', resultIndex: 'answer', setItems: 10},
        {icon: 'castle', name:'המצור על הממלכה - כפל', type: 'app', appType: 'kingdom_siege', hidden: true, listName: 'MULTIPLICATION', questionIndex: 'question', resultIndex: 'answer', setItems: 10, title: 'כבשו את הדגלים והגנו על הממלכה!'},
      ]
    },
    {
      name: 'ידע כללי',
      type: 'menu',
      items: [
        {icon: 'format_size', name:'חודשי השנה', type: 'app', appType: 'mcq', listName: 'MONTHS', questionIndex: 'name', resultIndex: 'month_number'},
        {icon: 'format_size', name:'ערי בירה', type: 'app', appType: 'mcq', listName: 'COUNTRIES', questionIndex: 'name', resultIndex: 'capital'},
        {icon: 'format_size', name:'אתרים מפורסמים', type: 'app', appType: 'mcq', listName: 'COUNTRIES', questionIndex: 'name', resultIndex: 'monument'},
        {icon: 'format_size', name:'סופרים', type: 'app', appType: 'mcq', listName: 'AUTHORS', questionIndex: 'name', resultIndex: 'book'},
        {icon: 'format_size', name:'מדענים', type: 'app', appType: 'mcq', listName: 'SCIENTISTS', questionIndex: 'name', resultIndex: 'theory'},
        {icon: 'format_size', name:'ציירים', type: 'app', appType: 'mcq', listName: 'PAINTERS', questionIndex: 'name', resultIndex: 'artwork'},
      ]
    },
    {
      name: 'עברית',
      type: 'menu',
      items: [
        {icon: 'format_size', name:'אותיות', type: 'app', appType: 'mcq', listName: 'hebrewAlphabet', questionIndex: 'letterName', resultIndex: 'letter'},
        {icon: 'format_list_numbered', name:'מספרים', type: 'app', appType: 'mcq', listName: 'HEBREW_NUMBERS', questionIndex: 'numberName', resultIndex: 'number'},
        {icon: 'format_size', name:'אותיות עם ניקוד', type: 'app', appType: 'mcq', listName: 'HEBREW_LETTERS_WITH_NIKUD', questionIndex: 'letter', resultIndex: 'letter', questionType: 'speech'},
        {icon: 'sports_esports', name:'מבוך האותיות', type: 'app', appType: 'treasure_maze', listName: 'hebrewAlphabet', questionIndex: 'letterName', resultIndex: 'letter', questionType: 'speech', title: 'הקשב לאות ובחר את הדלת הנכונה'},
        {icon: 'format_size', name:'השם שלי', type: 'app', appType: 'mcq', listName: 'NAME', questionIndex: 'letterName', resultIndex: 'letter'},
        {icon: 'water_drop', name:'מסע המים', type: 'app', appType: 'water_pipeline', listName: 'hebrewAlphabet', questionIndex: 'letterName', resultIndex: 'letter', setItems: 1, title: 'פתחו את החסימות והחזירו את המים!'},
        {icon: 'map', name:'מבוך הקלף - אותיות', type: 'app', appType: 'scribble_dungeon', listName: 'hebrewAlphabet', questionIndex: 'letterName', resultIndex: 'letter', questionType: 'speech', setItems: 2, title: 'הקשיבו לשם האות ובחרו נכון'},
        {
              name: 'אותיות (התקדמות משותפת)',
              type: 'menu',
              // Shared-progress group (groups.js, group "otiot"): all the games
              // below learn the SAME letters (hebrewAlphabet) under one shared
              // knowledge key — pick any game, and progress carries across all.
              // Keep the game order in sync with SHARED_GROUPS.otiot.games (the
              // grp-otiot-<n> index is the game's identity — append new games only).
              // IMPORTANT: this must stay LAST in the עברית menu. Menu item ids
              // are position-based (route_index), so inserting a new item in the
              // middle shifts the id — and therefore the saved progress — of
              // every item after it. Only ever append at the end.
              items: [
                {icon: 'format_shapes',  name:'בחירה מרובה',    type: 'app', link: '/play/mcq/grp-otiot-0'},
                {icon: 'sports_esports', name:'מטווח בלונים',   type: 'app', link: '/play/balloon_shooter/grp-otiot-1'},
                {icon: 'timeline',       name:'חבר במילים',     type: 'app', link: '/play/word_link/grp-otiot-2'},
                {icon: 'sports_esports', name:'מבוך האוצר',     type: 'app', link: '/play/treasure_maze/grp-otiot-3'},
                {icon: 'directions_run', name:'הרפתקת ריצה',    type: 'app', link: '/play/platformer/grp-otiot-4'},
                {icon: 'sports_kabaddi', name:'דו-קרב',         type: 'app', link: '/play/duel_shooter/grp-otiot-5'},
                {icon: 'auto_fix_high',  name:'דו-קרב הקוסמים', type: 'app', link: '/play/wizard_duel/grp-otiot-6'},
                {icon: 'map',            name:'מבוך הקלף',      type: 'app', link: '/play/scribble_dungeon/grp-otiot-7'},
                {icon: 'water_drop',     name:'מסע המים',       type: 'app', link: '/play/water_pipeline/grp-otiot-8'},
                {icon: 'security',       name:'הגנת הידע',      type: 'app', link: '/play/knowledge_defense/grp-otiot-9'},
                {icon: 'arrow_downward', name:'תשובות נופלות',  type: 'app', link: '/play/falling_answers/grp-otiot-10'},
                {icon: 'back_hand',      name:'זירת הגבישים',   type: 'app', link: '/play/crystal_arena/grp-otiot-11'},
              ]
            },
      ]
    },
    {
      name: 'תרגול',
      type: 'menu',
      items: [
        {icon: 'volume_up', name:' שמע לאות גדולה', type: 'app', appType: 'mcq', listName: 'practiceABC', questionIndex: 'audio', resultIndex: 'englishUpperCase', setItems: 4},
        {icon: 'record_voice_over', name: 'אמור את שם האות', type: 'app', appType: 's2t', listName: 'practiceABC', questionIndex: 'englishUpperCase', resultIndex: 'englishUpperCase', setItems: 5, title: 'אמור בקול את שם האות'},
        {icon: 'volume_up', name:' מה הצבע', type: 'app', appType: 'mcq', listName: 'FAVORITE_COLOR_LESSON', questionIndex: 'english_name', resultIndex: 'hebrew', setItems: 1},
        {icon: 'sports_esports', name:'מבוך התיאורים', type: 'app', appType: 'treasure_maze', listName: 'BIG_VACATION_SIZES', questionIndex: 'english_name', resultIndex: 'picture', setItems: 1, title: 'הקשב למילה ובחר את הדלת הנכונה'},
      ]
    },
    {
      name: 'מפעל',
      type: 'menu',
      items: [
        {icon: 'precision_manufacturing', name:'מפעל הצעצועים', type: 'app', appType: 'factory_tycoon', listName: 'FACTORY_UPGRADES', questionIndex: 'name', resultIndex: 'name', setItems: 4, quizListName: 'ENGLISH_CHAPTER4_ALL', quizQuestionIndex: 'english_name', quizResultIndex: 'hebrew', quizSetItems: 10, title: 'ענו נכון על שאלות פרק 4 כדי לשדרג את המפעל'},
      ]
    },
  ]
};

// Append only: existing positional app IDs stay unchanged.
// Add newly registered shared games at the end of their existing menu. Menus
// may also contain submenus, so determine the group from direct links only.
function appendMissingSharedGameMenus(items) {
  if (!Array.isArray(items)) return;
  items.forEach(item => {
    if (!item || !Array.isArray(item.items)) return;
    appendMissingSharedGameMenus(item.items);
    const links = item.items.map(child => child && child.link).filter(Boolean);
    const ids = links.map(link => /\/play\/[^/]+\/grp-([a-z0-9]+)-\d+$/.exec(link)).filter(Boolean);
    const groupId = ids.length ? ids[0][1] : null;
    if (!groupId || ids.some(match => match[1] !== groupId)) return;
    const present = new Set(links);
    getSharedGroupMenuItems(groupId).forEach(game => {
      if (!present.has(game.link)) item.items.push(game);
    });
  });
}
appendMissingSharedGameMenus(apps.items);

apps.items.push({name: 'Hexkeep · הכפר החי', hidden: true, type: 'menu', items: [
  {icon: 'holiday_village', name: 'Hexkeep: The Living Village', type: 'app', appType: 'hexkeep', listName: 'ADDITION', questionIndex: 'question', resultIndex: 'answer', setItems: 10, title: 'בנו כפר חי והגנו עליו בעזרת הלמידה'}
]});
