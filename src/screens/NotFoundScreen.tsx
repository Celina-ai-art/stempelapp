import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { BrandMark } from '../components/Logo';

export function NotFoundScreen() {
  return (
    <div className="page page--notfound">
      <div className="card notfound">
        <div className="notfound__mark">
          <BrandMark size={52} />
        </div>
        <p className="eyebrow">Fehler 404</p>
        <h1 className="notfound__title">
          Diese Seite hat <em>Feierabend.</em>
        </h1>
        <p className="notfound__text">
          Die Adresse gibt es nicht oder sie wurde verschoben. Kein Problem – deine Zeiten sind sicher und warten
          auf der Startseite auf dich.
        </p>
        <Link to="/" className="btn btn--primary btn--lg">
          <ArrowLeft size={18} aria-hidden="true" /> Zurück zu Heute
        </Link>
        <Compass className="notfound__deco" size={180} strokeWidth={0.8} aria-hidden="true" />
      </div>
    </div>
  );
}
