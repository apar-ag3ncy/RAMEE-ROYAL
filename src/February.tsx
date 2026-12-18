// Drawn as one piece so the masthead keeps its fine strokes and spacing on
// both phone platforms. The adjacent heading supplies the accessible month.
export function February() {
  const r = 'M0 0H32C51 0 63 8 63 24C63 38 53 46 38 48C57 50 61 58 62 75C63 93 63 101 73 98L74 99C56 106 48 97 47 76C46 54 43 49 29 49H23V98H33V100H0V98H9V2H0ZM23 2V47H29C43 47 47 40 47 24C47 8 42 2 30 2Z'
  return (
    <svg className="issue-month" viewBox="0 -2 539 105" fill="currentColor" fillRule="evenodd" aria-hidden>
      <path d="M0 0H58L59 26H57C55 10 50 2 35 2H23V48H28C40 48 43 44 44 31H46V67H44C43 54 40 50 28 50H23V98H35V100H0V98H9V2H0Z" />
      <path transform="translate(61)" d="M0 0H58L59 26H57C55 10 50 2 35 2H23V47H28C40 47 43 43 44 30H46V66H44C43 53 40 49 28 49H23V98H36C53 98 59 87 61 69H63L62 100H0V98H9V2H0Z" />
      <path transform="translate(127)" d="M0 0H30C49 0 61 8 61 24C61 37 52 44 38 47C56 49 66 58 66 73C66 91 52 100 32 100H0V98H9V2H0ZM23 2V46H28C41 46 46 40 46 24S41 2 29 2ZM23 48V98H30C45 98 50 91 50 73C50 56 44 48 29 48Z" />
      <path transform="translate(196)" d={r} />
      <path transform="translate(262)" d="M0 0H33V2H23V70C23 90 27 99 41 99C55 99 63 90 63 71V2H53V0H75V2H65.5V71C65.5 92 56 102 39 102C19 102 9 93 9 71V2H0Z" />
      <path transform="translate(326)" d="M0 100V98H8L36 -1H38L68 98H75V100H42V98H53L44 67H19L10.5 98H21V100ZM19.6 65H43.4L31.3 23Z" />
      <path transform="translate(402)" d={r} />
      <path transform="translate(466)" d="M0 0H35V2H24L44 52L63 2H52V0H73V2H65.5L45 56V98H55V100H21V98H31V57L8 2H0Z" />
    </svg>
  )
}
