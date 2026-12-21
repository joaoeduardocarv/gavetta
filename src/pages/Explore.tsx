import { Navigate } from "react-router-dom";

/** Endereço antigo/compartilhável: o Explorar mora na aba Explorar da tela Gavettas. */
export default function Explore() {
  return <Navigate to="/?aba=explorar" replace />;
}
