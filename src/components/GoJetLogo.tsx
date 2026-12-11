/** Assinatura tipográfica GOJET (GO + JET azul) — mesma classe tipográfica do título do hero. Não substitui a marca oficial JET. */
export default function GoJetLogo({ className = '' }: { className?: string }) {
  return <span className={`gj-logo ${className}`} aria-hidden="true"><b>GO</b><b data-text="JET">JET</b></span>;
}
