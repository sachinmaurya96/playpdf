import type { Metadata } from "next";
import { InfoPage } from "@/components/site/InfoPage";

export const metadata: Metadata = {
  title: "Open-source licences",
  description: "Open-source software and fonts used by PlayPDF, with their licences.",
};

const ROWS: [string, string, string, string][] = [
  ["PDF.js (pdfjs-dist)", "Rendering and reading PDFs", "Apache-2.0", "pdfjs-dist.txt"],
  ["PDF.js image decoders (OpenJPEG, JBIG2, qcms)", "Decoding images inside PDFs", "BSD-2-Clause, BSD-3-Clause, MIT, Apache-2.0", "pdfjs-wasm-license_openjpeg.txt"],
  ["pdf-lib", "Creating and changing PDFs", "MIT", "pdf-lib.txt"],
  ["fflate", "Creating ZIP files", "MIT", "fflate.txt"],
  ["QPDF WebAssembly build", "Planned: password protection", "ISC (QPDF itself: Apache-2.0)", "neslinesli93_qpdf-wasm.txt"],
  ["Transformers.js (@huggingface/transformers)", "Running AI models in the browser (AI tools only)", "Apache-2.0", "huggingface_transformers.txt"],
  ["ONNX Runtime Web", "AI model inference engine (AI tools only)", "MIT", "onnxruntime-web.txt"],
  ["React and React DOM", "User interface", "MIT", "react.txt"],
  ["Next.js", "Site framework", "MIT", "next.txt"],
  ["three.js", "3D illustrations on the home page", "MIT", "three.txt"],
  ["nspell", "Spell checking in Studio", "MIT", "nspell.txt"],
  ["English Hunspell dictionary (dictionary-en, from SCOWL)", "Spell checking in Studio", "MIT and BSD", "dictionary-en.txt"],
  ["SymSpell English frequency dictionary (Wolf Garbe)", "Ranking spelling suggestions in Studio", "MIT", "symspell-frequency-dictionary.txt"],
  ["regenerator-runtime", "Helper the font shaper needs for Hindi and other Devanagari text", "MIT", "regenerator-runtime.txt"],
  ["fontkit (@pdf-lib/fontkit)", "Embedding fonts in Studio exports", "MIT", "pdf-lib_fontkit.txt"],
  ["Lucide icons", "Icons", "ISC", "lucide-react.txt"],
  ["Inter", "Interface typeface", "SIL Open Font License 1.1", "fontsource-variable_inter.txt"],
  ["Source Serif 4", "Heading typeface", "SIL Open Font License 1.1", "fontsource-variable_source-serif-4.txt"],
  ...(
    [
      ["Inter", "inter"], ["Roboto", "roboto"], ["Open Sans", "open-sans"], ["Poppins", "poppins"], ["Montserrat", "montserrat"], ["Raleway", "raleway"],
      ["Lora", "lora"], ["Merriweather", "merriweather"], ["EB Garamond", "eb-garamond"], ["Playfair Display", "playfair-display"], ["Oswald", "oswald"],
      ["Caveat", "caveat"], ["Dancing Script", "dancing-script"], ["Pacifico", "pacifico"], ["Hind", "hind"], ["Noto Sans Devanagari", "noto-sans-devanagari"],
      ["Source Code Pro", "source-code-pro"],
    ] as const
  ).map(([name, slug]): [string, string, string, string] => [name, "Studio typeface, embedded in PDFs you export", "SIL Open Font License 1.1", `fontsource_${slug}.txt`]),
  ...(
    [
      ["Arimo", "arimo", "Arial and Helvetica"], ["Tinos", "tinos", "Times New Roman"], ["Cousine", "cousine", "Courier New"],
      ["Carlito", "carlito", "Calibri"], ["Caladea", "caladea", "Cambria"], ["Gelasio", "gelasio", "Georgia"],
    ] as const
  ).map(([name, slug, like]): [string, string, string, string] => [name, `Studio typeface with the same letter widths as ${like}, used when editing PDF text`, "SIL Open Font License 1.1", `fontsource_${slug}.txt`]),
  ...(
    [["Noto Sans Math", "noto-sans-math"], ["Noto Sans Symbols 2", "noto-sans-symbols-2"], ["Noto Sans Symbols", "noto-sans-symbols"]] as const
  ).map(([name, slug]): [string, string, string, string] => [name, "Arrows, check marks, shapes and maths signs in Studio text, embedded in PDFs you export", "SIL Open Font License 1.1", `fontsource_${slug}.txt`]),
];

export default function LicensesPage() {
  return (
    <InfoPage
      eyebrow="Acknowledgements"
      title="Open-source licences"
      lead="PlayPDF is built on open-source software and fonts. Thank you to their authors."
    >
      <table>
        <thead>
          <tr>
            <th scope="col">Component</th>
            <th scope="col">Used for</th>
            <th scope="col">Licence</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([name, use, licence, file]) => (
            <tr key={name}>
              <td>{name}</td>
              <td>{use}</td>
              <td>
                <a href={`/licenses/${file}`}>{licence}</a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>AI models (downloaded only if you choose)</h2>
      <ul>
        <li>
          Qwen2.5 0.5B Instruct (ONNX conversion by onnx-community, revision 22942cb), Apache License 2.0, by the Qwen team.
        </li>
        <li>all-MiniLM-L6-v2 (ONNX conversion by Xenova, revision 751bff3), Apache License 2.0, from sentence-transformers.</li>
        <li>
          ALBERT base v2 (ONNX conversion by Xenova, revision 4858956), Apache License 2.0, by Google Research. Ranks
          spelling suggestions in Studio.
        </li>
        <li>
          Whisper base (ONNX conversion by onnx-community, revision 27a07b4), Apache License 2.0, by OpenAI. Speech to
          text for voice typing in Studio.
        </li>
      </ul>
      <p>
        Model files are downloaded from huggingface.co at these fixed revisions, never bundled with the site.
      </p>
      <p>
        All other files are served from this site. Full licence texts, including those for each PDF.js image decoder, are
        available under <code>/licenses/</code>.
      </p>
    </InfoPage>
  );
}
