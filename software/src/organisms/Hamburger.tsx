import { ReactNode } from 'react';
import styles from '@/styles/Hamburger.module.css';

interface HamburgerProps {
  isOpen: boolean;
  onToggle: () => void;
}


export function Hamburger({ isOpen, onToggle }: HamburgerProps) {

  return (
    <nav className={styles.navbar}>
      {/* <div className={styles.logo}>NorthCharts</div> */}

      {/* The Hamburger Icon */}
      <button className={styles.hamburger} onClick={onToggle}>
        <span className={isOpen ? styles.barOpen : styles.bar}></span>
        <span className={isOpen ? styles.barOpen : styles.bar}></span>
        <span className={isOpen ? styles.barOpen : styles.bar}></span>
      </button>
    </nav>
  );
};